package com.assetflow.employee.service;

import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.auth.repository.RefreshTokenRepository;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.config.BusinessDate;
import com.assetflow.employee.entity.DepartureType;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.entity.Offboarding;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.employee.repository.OffboardingRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.license.entity.LicenseAssignmentStatus;
import com.assetflow.license.repository.LicenseAssignmentRepository;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class OffboardingService {
    private final EmployeeRepository employees;
    private final OffboardingRepository offboardings;
    private final AssetAssignmentRepository assignments;
    private final LicenseAssignmentRepository allocations;
    private final UserRepository users;
    private final RefreshTokenRepository refreshTokens;
    private final BusinessDate businessDate;
    private final AuditLogService audit;

    public record Item(UUID id, UUID resourceId, String label) {}
    public record Account(String username, boolean enabled) {}
    public enum Status { SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED }
    public record Checklist(UUID employeeId, String employeeName, UUID id, LocalDate departureDate,
                            Status status, DepartureType departureType, String notes,
                            boolean departureDetailsSupported, LocalDate businessDate,
                            Instant cutoffAt, Instant cancelledAt, Instant completedAt,
                            Account account, List<Item> equipment, List<Item> licenses) {}
    public record HistoryEntry(UUID id, UUID employeeId, String employeeName, LocalDate departureDate,
                               Status status, Instant closedAt, DepartureType departureType, String notes) {}

    @Transactional(readOnly = true)
    public Checklist review(UUID employeeId, UserPrincipal actor) {
        Employee employee = employees.findById(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
        return checklist(employee, offboardings.findFirstByEmployeeIdOrderByCreatedAtDesc(employeeId).orElse(null),
                actor.hasPermission("OFFBOARDING_MANAGE"), canReadHrDetails(actor));
    }

    @Transactional(readOnly = true)
    public List<Checklist> queue() {
        return offboardings.findOpen().stream().map(o -> checklist(o.getEmployee(), o, false, false)).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<HistoryEntry> history(UUID employeeId, Pageable pageable, UserPrincipal actor) {
        boolean privateDetails = canReadHrDetails(actor);
        return PageResponse.from(offboardings.findHistory(employeeId, pageable), o ->
                new HistoryEntry(o.getId(), o.getEmployee().getId(), o.getEmployee().getFullName(), o.getDepartureDate(),
                        status(o), o.getCancelledAt() != null ? o.getCancelledAt() : o.getCompletedAt(),
                        privateDetails ? o.getDepartureType() : null, privateDetails ? o.getDepartureNotes() : null));
    }

    @Transactional
    public Checklist start(UUID employeeId, LocalDate date, DepartureType type, String notes, UserPrincipal actor, String ip) {
        Employee employee = lockEmployee(employeeId);
        if (employee.getEmploymentStatus() == EmploymentStatus.INACTIVE) {
            throw new BusinessRuleException("Only current employees can start offboarding");
        }
        if (date.isBefore(employee.getHireDate())) {
            throw new BusinessRuleException("Departure date cannot precede the hire date");
        }
        if (offboardings.findByEmployeeIdAndCancelledAtIsNull(employeeId).isPresent()) {
            throw new ConflictException("Offboarding already exists for this employee");
        }

        Offboarding offboarding = new Offboarding();
        offboarding.setEmployee(employee);
        offboarding.setDepartureDate(date);
        offboarding.setDepartureType(type);
        offboarding.setDepartureNotes(notes == null || notes.isBlank() ? null : notes.strip());
        offboarding.setCreatedAt(Instant.now());
        offboardings.save(offboarding);
        record(offboarding, actor, "OFFBOARDING_STARTED", "Scheduled employee offboarding", null,
                Map.of("departureDate", date.toString()), ip);
        advance(offboarding);
        return checklist(employee, offboarding, true, canReadHrDetails(actor));
    }

    @Transactional
    public Checklist cancel(UUID employeeId, UUID id, UserPrincipal actor, String ip) {
        Employee employee = lockEmployee(employeeId);
        Offboarding offboarding = offboardings.findByEmployeeIdAndCancelledAtIsNull(employeeId)
                .filter(o -> o.getId().equals(id))
                .orElseThrow(() -> new ResourceNotFoundException("Offboarding", id));
        if (offboarding.getCutoffAt() != null || !offboarding.getDepartureDate().isAfter(businessDate.today())) {
            throw new ConflictException("Offboarding can only be cancelled before the departure date");
        }
        offboarding.setCancelledAt(Instant.now());
        record(offboarding, actor, "OFFBOARDING_CANCELLED", "Cancelled employee offboarding",
                Map.of("status", "SCHEDULED"), Map.of("status", "CANCELLED"), ip);
        return checklist(employee, offboarding, true, canReadHrDetails(actor));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void process(UUID employeeId) {
        lockEmployee(employeeId);
        offboardings.findByEmployeeIdAndCancelledAtIsNull(employeeId).ifPresent(this::advance);
    }

    private void advance(Offboarding offboarding) {
        if (offboarding.getCompletedAt() != null || offboarding.getDepartureDate().isAfter(businessDate.today())) {
            return;
        }
        Employee employee = offboarding.getEmployee();
        UUID employeeId = employee.getId();
        if (offboarding.getCutoffAt() == null) {
            Instant now = Instant.now();
            Map<String, Object> before = new LinkedHashMap<>();
            Map<String, Object> after = new LinkedHashMap<>();
            before.put("employmentStatus", employee.getEmploymentStatus().name());
            after.put("employmentStatus", "INACTIVE");
            after.put("terminatedAt", offboarding.getDepartureDate().toString());
            after.put("offboardingId", offboarding.getId().toString());
            users.findByEmployeeId(employeeId).ifPresent(user -> {
                before.put("accountEnabled", user.isEnabled());
                after.put("accountEnabled", false);
                after.put("accountId", user.getId().toString());
                user.setEnabled(false);
                refreshTokens.revokeAllActiveByUserId(user.getId(), now);
            });
            employee.setEmploymentStatus(EmploymentStatus.INACTIVE);
            employee.setTerminatedAt(offboarding.getDepartureDate());
            offboarding.setCutoffAt(now);
            record(offboarding, null, "OFFBOARDING_ACCESS_CUTOFF", "Applied employee departure cutoff", before, after, null);
        }
        if (!assignments.existsByEmployeeIdAndStatus(employeeId, AssignmentStatus.ACTIVE)
                && !allocations.existsByEmployeeIdAndStatus(employeeId, LicenseAssignmentStatus.ACTIVE)) {
            offboarding.setCompletedAt(Instant.now());
            record(offboarding, null, "OFFBOARDING_COMPLETED", "Resolved all offboarding obligations",
                    Map.of("status", "ACCESS_CUTOFF"), Map.of("status", "COMPLETED"), null);
        }
    }

    private Employee lockEmployee(UUID employeeId) {
        return employees.findByIdForUpdate(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
    }

    private Checklist checklist(Employee employee, Offboarding offboarding, boolean showAccount, boolean privateDetails) {
        UUID id = employee.getId();
        Account account = showAccount ? users.findByEmployeeId(id)
                .map(user -> new Account(user.getUsername(), user.isEnabled())).orElse(null) : null;
        var equipment = assignments.findByEmployeeIdAndStatus(id, AssignmentStatus.ACTIVE).stream()
                .map(a -> new Item(a.getId(), a.getAsset().getId(), a.getAsset().getAssetTag() + " · " + a.getAsset().getName()))
                .toList();
        var licenses = allocations.findByEmployeeIdAndStatus(id, LicenseAssignmentStatus.ACTIVE).stream()
                .map(a -> new Item(a.getId(), a.getLicense().getId(), a.getLicense().getSoftwareName()))
                .toList();
        return new Checklist(id, employee.getFullName(), offboarding == null ? null : offboarding.getId(),
                offboarding == null ? null : offboarding.getDepartureDate(), status(offboarding),
                privateDetails && offboarding != null ? offboarding.getDepartureType() : null,
                privateDetails && offboarding != null ? offboarding.getDepartureNotes() : null,
                true, businessDate.today(),
                offboarding == null ? null : offboarding.getCutoffAt(),
                offboarding == null ? null : offboarding.getCancelledAt(),
                offboarding == null ? null : offboarding.getCompletedAt(), account, equipment, licenses);
    }

    private static Status status(Offboarding row) {
        if (row == null) return null;
        if (row.getCancelledAt() != null) return Status.CANCELLED;
        if (row.getCompletedAt() != null) return Status.COMPLETED;
        return row.getCutoffAt() != null ? Status.IN_PROGRESS : Status.SCHEDULED;
    }

    private static boolean canReadHrDetails(UserPrincipal actor) {
        return actor.hasRole(RoleName.HR_MANAGER) || actor.hasRole(RoleName.SUPER_ADMIN);
    }

    private void record(Offboarding o, UserPrincipal actor, String action, String description,
                        Map<String, Object> before, Map<String, Object> after, String ip) {
        audit.record(actor == null ? null : actor.getId(), actor == null ? null : actor.getUsername(),
                action, "EMPLOYEE", o.getEmployee().getId(), description, before, after, ip);
    }
}
