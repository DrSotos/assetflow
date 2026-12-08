package com.assetflow.request.service;

import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ForbiddenException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.maintenance.dto.MaintenanceCreateRequest;
import com.assetflow.maintenance.entity.MaintenancePriority;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.maintenance.service.MaintenanceService;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.notification.service.NotificationService;
import com.assetflow.request.entity.ItRequest;
import com.assetflow.request.entity.ItRequest.Kind;
import com.assetflow.request.entity.ItRequest.Status;
import com.assetflow.request.repository.ItRequestRepository;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.RoleName;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ItRequestService {
    private static final Set<RoleName> TRIAGE_ROLES = Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN);
    private final ItRequestRepository requests;
    private final EmployeeRepository employees;
    private final AssetRepository assets;
    private final AssetAssignmentRepository assignments;
    private final MaintenanceService maintenanceService;
    private final MaintenanceRepository maintenance;
    private final NotificationService notifications;
    private final AuditLogService audit;

    public record Response(UUID id, UUID employeeId, String employeeName, Kind kind, Status status, String title,
                           String description, UUID assetId, String assetTag, UUID maintenanceId,
                           MaintenanceStatus maintenanceStatus, String decisionReason, Instant createdAt) {}

    @Transactional(readOnly = true)
    public PageResponse<Response> list(Status status, Pageable pageable, UserPrincipal actor) {
        UUID employeeId = actor.hasPermission("REQUEST_TRIAGE") ? null : requireEmployeeId(actor);
        return PageResponse.from(requests.findAll((root, query, cb) -> cb.and(
                employeeId == null ? cb.conjunction() : cb.equal(root.get("employee").get("id"), employeeId),
                status == null ? cb.conjunction() : cb.equal(root.get("status"), status)), pageable), this::response);
    }

    @Transactional(readOnly = true)
    public Response get(UUID id, UserPrincipal actor) {
        ItRequest request = requests.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("IT request", id));
        if (!actor.hasPermission("REQUEST_TRIAGE") && !requireEmployeeId(actor).equals(request.getEmployee().getId())) {
            throw new ResourceNotFoundException("IT request", id);
        }
        return response(request);
    }

    @Transactional
    public Response report(UUID assetId, String title, String description, UserPrincipal actor, String ip) {
        UUID employeeId = requireEmployeeId(actor);
        var employee = employees.findByIdForUpdate(employeeId)
                .orElseThrow(() -> new ForbiddenException("An active employee profile is required"));
        if (employee.getEmploymentStatus() == EmploymentStatus.INACTIVE) {
            throw new ForbiddenException("An active employee profile is required");
        }
        var asset = assets.findByIdForUpdate(assetId)
                .orElseThrow(() -> new ResourceNotFoundException("Assigned asset", assetId));
        var active = assignments.findByAssetIdAndStatus(assetId, AssignmentStatus.ACTIVE);
        if (active.isEmpty() || !employeeId.equals(active.get().getEmployee().getId())) {
            throw new ResourceNotFoundException("Assigned asset", assetId);
        }

        ItRequest request = new ItRequest();
        request.setEmployee(employee);
        request.setKind(Kind.PROBLEM);
        request.setStatus(Status.PENDING);
        request.setTitle(title.strip());
        request.setDescription(description.strip());
        request.setAsset(asset);
        requests.save(request);
        record(request, null, actor, ip);
        notifications.notifyRoles(TRIAGE_ROLES, NotificationType.IT_REQUEST_SUBMITTED, "New IT request",
                employee.getFullName() + " reported a problem with " + asset.getAssetTag(), "IT_REQUEST", request.getId(), null);
        return response(request);
    }

    @Transactional
    public Response decide(UUID id, boolean accepted, String reason, UserPrincipal actor, String ip) {
        ItRequest request = lock(id);
        if (request.getStatus() != Status.PENDING) {
            throw new ConflictException("This request has already been reviewed");
        }
        if (accepted) {
            var ticket = maintenanceService.create(new MaintenanceCreateRequest(request.getAsset().getId(),
                    request.getTitle(), request.getDescription(), MaintenancePriority.MEDIUM,
                    null, null, null, null), actor, ip);
            request.setMaintenance(maintenance.getReferenceById(ticket.id()));
            request.setStatus(Status.ACCEPTED);
        } else {
            if (reason == null || reason.isBlank()) {
                throw new BusinessRuleException("Enter a reason for rejecting this report");
            }
            request.setStatus(Status.REJECTED);
        }
        request.setDecisionReason(reason == null ? null : reason.strip());
        record(request, Status.PENDING, actor, ip);
        notifyEmployee(request);
        return response(request);
    }

    private UUID requireEmployeeId(UserPrincipal actor) {
        if (actor.getEmployeeId() == null) {
            throw new ForbiddenException("An employee profile must be linked to your account");
        }
        return actor.getEmployeeId();
    }

    private ItRequest lock(UUID id) {
        return requests.findByIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("IT request", id));
    }

    private void notifyEmployee(ItRequest request) {
        notifications.notifyEmployeeIfLinked(request.getEmployee().getId(), NotificationType.IT_REQUEST_UPDATED,
                "IT request updated", "IT updated your request: " + request.getTitle(), "IT_REQUEST", request.getId());
    }

    private void record(ItRequest request, Status previous, UserPrincipal actor, String ip) {
        audit.record(actor.getId(), actor.getUsername(),
                previous == null ? "IT_REQUEST_SUBMITTED" : "IT_REQUEST_" + request.getStatus().name(),
                "IT_REQUEST", request.getId(), request.getTitle(),
                previous == null ? null : Map.of("status", previous.name()),
                request.getDecisionReason() == null ? Map.of("status", request.getStatus().name())
                        : Map.of("status", request.getStatus().name(), "reason", request.getDecisionReason()), ip);
    }

    private Response response(ItRequest request) {
        var asset = request.getAsset();
        var ticket = request.getMaintenance();
        return new Response(request.getId(), request.getEmployee().getId(), request.getEmployee().getFullName(),
                request.getKind(), request.getStatus(), request.getTitle(), request.getDescription(),
                asset == null ? null : asset.getId(), asset == null ? null : asset.getAssetTag(),
                ticket == null ? null : ticket.getId(), ticket == null ? null : ticket.getStatus(),
                request.getDecisionReason(), request.getCreatedAt());
    }
}
