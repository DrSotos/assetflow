package com.assetflow.license.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.crypto.AesGcmEncryptionService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.config.AppProperties;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.employee.repository.EmployeeSpecifications;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.license.dto.LicenseAllocateRequest;
import com.assetflow.license.dto.LicenseAssignmentResponse;
import com.assetflow.license.dto.LicenseEmployeeOption;
import com.assetflow.license.dto.LicenseRevokeRequest;
import com.assetflow.license.dto.SoftwareLicenseRequest;
import com.assetflow.license.dto.SoftwareLicenseResponse;
import com.assetflow.license.entity.LicenseAssignment;
import com.assetflow.license.entity.LicenseAssignmentStatus;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.LicenseType;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.mapper.LicenseMapper;
import com.assetflow.license.repository.LicenseAssignmentRepository;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.license.repository.SoftwareLicenseSpecifications;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.notification.service.NotificationService;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import com.assetflow.employee.service.DepartureAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class SoftwareLicenseService {

    private final DepartureAccess departureAccess;

    private static final Set<RoleName> ADMIN_ROLES = Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN);

    private final SoftwareLicenseRepository licenseRepository;
    private final LicenseAssignmentRepository licenseAssignmentRepository;
    private final EmployeeRepository employeeRepository;
    private final UserRepository userRepository;
    private final AesGcmEncryptionService encryptionService;
    private final LicenseMapper licenseMapper;
    private final AuditLogService auditLogService;
    private final NotificationService notificationService;
    private final AppProperties appProperties;

    @Transactional(readOnly = true)
    public PageResponse<SoftwareLicenseResponse> findAll(
            String search,
            LicenseStatus status,
            LicenseType licenseType,
            boolean available,
            Pageable pageable
    ) {
        var filters = SoftwareLicenseSpecifications.withFilters(search, status, licenseType);
        if (available) {
            filters = filters.and(SoftwareLicenseSpecifications.withAvailableSeats(LocalDate.now()));
        }
        Page<SoftwareLicense> page = licenseRepository.findAll(filters, pageable);
        // Never expose plaintext keys in list responses.
        return PageResponse.from(page, l -> licenseMapper.toResponse(l, false));
    }

    @Transactional(readOnly = true)
    public SoftwareLicenseResponse findById(UUID id, UserPrincipal currentUser) {
        SoftwareLicense license = licenseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("SoftwareLicense", id));
        boolean revealKey = currentUser.hasPermission("LICENSE_VIEW_KEY");
        return licenseMapper.toResponse(license, revealKey);
    }

    @Transactional
    public SoftwareLicenseResponse create(SoftwareLicenseRequest request, UserPrincipal actor, String clientIp) {
        validateDates(request.purchaseDate(), request.expirationDate());

        SoftwareLicense license = new SoftwareLicense();
        applyFields(license, request, true);
        license.setAllocatedSeats(0);
        license.setStatus(request.status() != null ? request.status() : LicenseStatus.ACTIVE);

        SoftwareLicense saved = licenseRepository.save(license);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "LICENSE_CREATED", "SOFTWARE_LICENSE", saved.getId(),
                "Registered software license " + saved.getSoftwareName() + " (" + saved.getTotalPurchasedSeats() + " seats)",
                null, Map.of("softwareName", saved.getSoftwareName(), "seats", saved.getTotalPurchasedSeats()), clientIp
        );

        return licenseMapper.toResponse(saved, actor.hasPermission("LICENSE_VIEW_KEY"));
    }

    @Transactional
    public SoftwareLicenseResponse update(
            UUID id,
            SoftwareLicenseRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        SoftwareLicense license = licenseRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("SoftwareLicense", id));

        validateDates(request.purchaseDate(), request.expirationDate());

        if (request.totalPurchasedSeats() < license.getAllocatedSeats()) {
            throw new BusinessRuleException(String.format(
                    "Total purchased seats (%d) cannot be lower than currently allocated seats (%d)",
                    request.totalPurchasedSeats(), license.getAllocatedSeats()));
        }

        Map<String, Object> oldSnapshot = Map.of(
                "totalPurchasedSeats", license.getTotalPurchasedSeats(),
                "status", license.getStatus().name()
        );

        applyFields(license, request, false);
        if (request.status() != null) {
            license.setStatus(request.status());
        }

        SoftwareLicense saved = licenseRepository.save(license);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "LICENSE_UPDATED", "SOFTWARE_LICENSE", saved.getId(),
                "Updated software license " + saved.getSoftwareName(),
                oldSnapshot,
                Map.of("totalPurchasedSeats", saved.getTotalPurchasedSeats(), "status", saved.getStatus().name()),
                clientIp
        );

        return licenseMapper.toResponse(saved, actor.hasPermission("LICENSE_VIEW_KEY"));
    }

    @Transactional
    public LicenseAssignmentResponse assign(
            UUID licenseId,
            LicenseAllocateRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        Employee employee = employeeRepository.findByIdForUpdate(request.employeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee", request.employeeId()));
        departureAccess.requireEligible(employee.getId());
        SoftwareLicense license = licenseRepository.findByIdForUpdate(licenseId)
                .orElseThrow(() -> new ResourceNotFoundException("SoftwareLicense", licenseId));

        LocalDate today = LocalDate.now();
        if (license.getStatus() != LicenseStatus.ACTIVE) {
            throw new BusinessRuleException("Cannot allocate seats on a " + license.getStatus() + " license");
        }
        if (license.getExpirationDate() != null && license.getExpirationDate().isBefore(today)) {
            throw new BusinessRuleException("Cannot allocate seats on an expired software license");
        }
        if (license.getAllocatedSeats() >= license.getTotalPurchasedSeats()) {
            throw new BusinessRuleException("Software license has no available seats remaining");
        }

        if (employee.getEmploymentStatus() != EmploymentStatus.ACTIVE) {
            throw new BusinessRuleException("Software licenses can only be allocated to ACTIVE employees");
        }
        if (licenseAssignmentRepository.existsByLicenseIdAndEmployeeIdAndStatus(
                licenseId, employee.getId(), LicenseAssignmentStatus.ACTIVE)) {
            throw new ConflictException("Employee already holds an active allocation for this software license");
        }

        User actorUser = userRepository.getReferenceById(actor.getId());

        LicenseAssignment assignment = new LicenseAssignment();
        assignment.setLicense(license);
        assignment.setEmployee(employee);
        assignment.setAssignedByUser(actorUser);
        assignment.setAssignedAt(Instant.now());
        assignment.setStatus(LicenseAssignmentStatus.ACTIVE);
        assignment.setNotes(trimToNull(request.notes()));
        LicenseAssignment saved = licenseAssignmentRepository.save(assignment);

        license.setAllocatedSeats(license.getAllocatedSeats() + 1);
        licenseRepository.save(license);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "LICENSE_ALLOCATED", "SOFTWARE_LICENSE", license.getId(),
                String.format("Allocated seat for %s to %s (%s)",
                        license.getSoftwareName(), employee.getFullName(), employee.getEmployeeCode()),
                null,
                Map.of("employeeId", employee.getId().toString(),
                        "allocatedSeats", license.getAllocatedSeats()),
                clientIp
        );

        int remaining = license.getAvailableSeats();
        if (remaining <= appProperties.notifications().lowSeatThreshold()) {
            notificationService.notifyRoles(
                    ADMIN_ROLES,
                    NotificationType.LICENSE_LOW_SEATS,
                    "Low Software License Seats",
                    String.format("%s has only %d seat(s) remaining out of %d.",
                            license.getSoftwareName(), remaining, license.getTotalPurchasedSeats()),
                    "SOFTWARE_LICENSE",
                    license.getId(),
                    "LOW_SEATS:" + license.getId() + ":" + remaining
            );
        }

        return licenseMapper.toAssignmentResponse(saved);
    }

    @Transactional
    public LicenseAssignmentResponse revoke(
            UUID licenseId,
            LicenseRevokeRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        SoftwareLicense license = licenseRepository.findByIdForUpdate(licenseId)
                .orElseThrow(() -> new ResourceNotFoundException("SoftwareLicense", licenseId));

        LicenseAssignment assignment = licenseAssignmentRepository
                .findByLicenseIdAndEmployeeIdAndStatus(licenseId, request.employeeId(), LicenseAssignmentStatus.ACTIVE)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "No active license allocation found for employee " + request.employeeId()));

        User actorUser = userRepository.getReferenceById(actor.getId());
        assignment.setStatus(LicenseAssignmentStatus.REVOKED);
        assignment.setRevokedAt(Instant.now());
        assignment.setRevokedByUser(actorUser);
        LicenseAssignment saved = licenseAssignmentRepository.save(assignment);

        if (license.getAllocatedSeats() > 0) {
            license.setAllocatedSeats(license.getAllocatedSeats() - 1);
            licenseRepository.save(license);
        }

        auditLogService.record(
                actor.getId(), actor.getUsername(), "LICENSE_REVOKED", "SOFTWARE_LICENSE", license.getId(),
                String.format("Revoked seat for %s from employee %s",
                        license.getSoftwareName(), assignment.getEmployee().getEmployeeCode()),
                null,
                Map.of("employeeId", request.employeeId().toString(),
                        "allocatedSeats", license.getAllocatedSeats()),
                clientIp
        );

        departureAccess.recordChecklistAction(request.employeeId(), saved.getId(), "LICENSE_REVOKED", actor, clientIp);
        return licenseMapper.toAssignmentResponse(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<LicenseAssignmentResponse> findAssignments(UUID licenseId, Pageable pageable) {
        if (!licenseRepository.existsById(licenseId)) {
            throw new ResourceNotFoundException("SoftwareLicense", licenseId);
        }
        return PageResponse.from(
                licenseAssignmentRepository.findByLicenseIdOrderByAssignedAtDesc(licenseId, pageable),
                licenseMapper::toAssignmentResponse
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<LicenseEmployeeOption> findEligibleEmployees(UUID licenseId, String search, Pageable pageable) {
        if (!licenseRepository.existsById(licenseId)) {
            throw new ResourceNotFoundException("SoftwareLicense", licenseId);
        }
        var eligible = EmployeeSpecifications.withFilters(search, null, null)
                .and(departureAccess.eligibleEmployees())
                .and((employee, query, cb) -> {
                    var activeAllocation = query.subquery(UUID.class);
                    var allocation = activeAllocation.from(LicenseAssignment.class);
                    activeAllocation.select(allocation.get("id")).where(
                            cb.equal(allocation.get("license").get("id"), licenseId),
                            cb.equal(allocation.get("employee").get("id"), employee.get("id")),
                            cb.equal(allocation.get("status"), LicenseAssignmentStatus.ACTIVE));
                    return cb.not(cb.exists(activeAllocation));
                });
        return PageResponse.from(employeeRepository.findAll(eligible, pageable),
                employee -> new LicenseEmployeeOption(employee.getId(),
                        employee.getFullName() + " (" + employee.getEmployeeCode() + ")"));
    }

    @Transactional(readOnly = true)
    public List<SoftwareLicenseResponse> findExpiring(int days) {
        int lookahead = Math.max(1, days);
        LocalDate today = LocalDate.now();
        return licenseRepository.findExpiringBetween(today, today.plusDays(lookahead)).stream()
                .map(l -> licenseMapper.toResponse(l, false))
                .toList();
    }

    private void applyFields(SoftwareLicense license, SoftwareLicenseRequest request, boolean isCreate) {
        license.setSoftwareName(request.softwareName().trim());
        license.setSoftwareVendor(request.softwareVendor().trim());
        license.setLicenseType(request.licenseType());
        license.setTotalPurchasedSeats(request.totalPurchasedSeats());
        license.setPurchaseDate(request.purchaseDate());
        license.setExpirationDate(request.expirationDate());
        license.setRenewalCost(request.renewalCost());
        license.setNotes(trimToNull(request.notes()));

        String rawKey = trimToNull(request.licenseKey());
        if (rawKey != null) {
            license.setEncryptedLicenseKey(encryptionService.encrypt(rawKey));
            license.setLicenseKeyLast4(rawKey.length() <= 4 ? rawKey : rawKey.substring(rawKey.length() - 4));
        } else if (isCreate) {
            license.setEncryptedLicenseKey(null);
            license.setLicenseKeyLast4(null);
        }
    }

    private void validateDates(LocalDate purchaseDate, LocalDate expirationDate) {
        if (expirationDate != null && expirationDate.isBefore(purchaseDate)) {
            throw new BusinessRuleException("License expiration date cannot precede purchase date");
        }
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
