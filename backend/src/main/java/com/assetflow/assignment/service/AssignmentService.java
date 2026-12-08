package com.assetflow.assignment.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.assignment.dto.CreateAssignmentRequest;
import com.assetflow.assignment.dto.ExtendAssignmentRequest;
import com.assetflow.assignment.dto.ReturnAssignmentRequest;
import com.assetflow.assignment.dto.TransferAssignmentRequest;
import com.assetflow.assignment.entity.AssetAssignment;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.config.BusinessDate;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.notification.service.NotificationService;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import com.assetflow.employee.service.DepartureAccess;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AssignmentService {

    private final DepartureAccess departureAccess;
    private final BusinessDate businessDate;

    private static final List<MaintenanceStatus> ACTIVE_MAINTENANCE_STATUSES =
            List.of(MaintenanceStatus.REPORTED, MaintenanceStatus.IN_PROGRESS);
    private static final Set<RoleName> ADMIN_ROLES = Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN);

    private final AssetAssignmentRepository assignmentRepository;
    private final AssetRepository assetRepository;
    private final EmployeeRepository employeeRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final UserRepository userRepository;
    private final AssignmentMapper assignmentMapper;
    private final AuditLogService auditLogService;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public PageResponse<AssignmentResponse> findAll(Pageable pageable) {
        return PageResponse.from(
                assignmentRepository.findAllByOrderByCreatedAtDesc(pageable),
                assignmentMapper::toResponse
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<AssignmentResponse> findActive(Pageable pageable) {
        return PageResponse.from(
                assignmentRepository.findByStatusOrderByCreatedAtDesc(AssignmentStatus.ACTIVE, pageable),
                assignmentMapper::toResponse
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<AssignmentResponse> findOverdue(Pageable pageable) {
        return PageResponse.from(assignmentRepository.findByStatusAndExpectedReturnDateBeforeOrderByExpectedReturnDateAscIdAsc(
                AssignmentStatus.ACTIVE, businessDate.today(), pageable), assignmentMapper::toResponse);
    }

    @Transactional(readOnly = true)
    public PageResponse<AssignmentResponse> findHistory(Pageable pageable) {
        return PageResponse.from(
                assignmentRepository.findByStatusNotOrderByCreatedAtDesc(AssignmentStatus.ACTIVE, pageable),
                assignmentMapper::toResponse
        );
    }

    @Transactional(readOnly = true)
    public AssignmentResponse findById(UUID id) {
        AssetAssignment assignment = assignmentRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("AssetAssignment", id));
        return assignmentMapper.toResponse(assignment);
    }

    @Transactional
    public AssignmentResponse assign(CreateAssignmentRequest request, UserPrincipal actor, String clientIp) {
        // Lock the recipient before the asset so this check is coordinated with employee status changes.
        Employee employee = employeeRepository.findByIdForUpdate(request.employeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee", request.employeeId()));
        Asset asset = assetRepository.findByIdForUpdate(request.assetId())
                .orElseThrow(() -> new ResourceNotFoundException("Asset", request.assetId()));

        if (maintenanceRepository.existsByAssetIdAndStatusIn(asset.getId(), ACTIVE_MAINTENANCE_STATUSES)
                || asset.getStatus() == AssetStatus.IN_REPAIR) {
            throw new BusinessRuleException("Asset undergoing active maintenance cannot be assigned");
        }
        if (asset.getStatus() != AssetStatus.AVAILABLE) {
            throw new BusinessRuleException("Asset cannot be assigned because its status is " + asset.getStatus());
        }
        if (assignmentRepository.existsByAssetIdAndStatus(asset.getId(), AssignmentStatus.ACTIVE)) {
            throw new ConflictException("Asset already has an active assignment");
        }

        departureAccess.requireEligible(employee.getId());
        if (employee.getEmploymentStatus() != EmploymentStatus.ACTIVE) {
            throw new BusinessRuleException("Assets can only be assigned to ACTIVE employees");
        }

        LocalDate assignmentDate = request.assignmentDate() != null ? request.assignmentDate() : businessDate.today();
        if (request.expectedReturnDate() != null && request.expectedReturnDate().isBefore(assignmentDate)) {
            throw new BusinessRuleException("Expected return date cannot precede assignment date");
        }

        User assignedBy = userRepository.getReferenceById(actor.getId());

        AssetAssignment assignment = new AssetAssignment();
        assignment.setAsset(asset);
        assignment.setEmployee(employee);
        assignment.setAssignedByUser(assignedBy);
        assignment.setAssignmentDate(assignmentDate);
        assignment.setExpectedReturnDate(request.expectedReturnDate());
        assignment.setStatus(AssignmentStatus.ACTIVE);
        assignment.setAssignmentNotes(trimToNull(request.assignmentNotes()));

        AssetAssignment saved = assignmentRepository.save(assignment);

        asset.setStatus(AssetStatus.ASSIGNED);
        asset.setCurrentEmployee(employee);
        assetRepository.save(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "ASSET_ASSIGNED", "ASSET_ASSIGNMENT", saved.getId(),
                String.format("Assigned asset %s to %s (%s)",
                        asset.getAssetTag(), employee.getFullName(), employee.getEmployeeCode()),
                Map.of("assetStatus", AssetStatus.AVAILABLE.name()),
                Map.of("assetStatus", AssetStatus.ASSIGNED.name(), "employeeId", employee.getId().toString()),
                clientIp
        );

        notificationService.notifyEmployeeIfLinked(
                employee.getId(),
                NotificationType.ASSET_ASSIGNED,
                "New Asset Assigned",
                String.format("Asset %s (%s) has been assigned to you.", asset.getAssetTag(), asset.getName()),
                "ASSET_ASSIGNMENT",
                saved.getId()
        );

        return assignmentMapper.toResponse(
                assignmentRepository.findWithDetailsById(saved.getId()).orElse(saved));
    }

    @Transactional
    public AssignmentResponse returnAsset(
            UUID assignmentId,
            ReturnAssignmentRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        Asset asset = lockAssetForAssignment(assignmentId);
        AssetAssignment assignment = loadAssignment(assignmentId);

        if (assignment.getStatus() != AssignmentStatus.ACTIVE) {
            throw new BusinessRuleException("Only ACTIVE assignments can be returned");
        }

        LocalDate returnDate = request.actualReturnDate() != null ? request.actualReturnDate() : businessDate.today();
        if (returnDate.isBefore(assignment.getAssignmentDate())) {
            throw new BusinessRuleException("Return date cannot precede assignment date");
        }

        User returnedBy = userRepository.getReferenceById(actor.getId());
        assignment.setStatus(AssignmentStatus.RETURNED);
        assignment.setActualReturnDate(returnDate);
        assignment.setReturnCondition(request.returnCondition());
        assignment.setReturnNotes(trimToNull(request.returnNotes()));
        assignment.setReturnedByUser(returnedBy);
        assignmentRepository.save(assignment);

        boolean hasActiveMaintenance = maintenanceRepository.existsByAssetIdAndStatusIn(
                asset.getId(), ACTIVE_MAINTENANCE_STATUSES);
        AssetStatus nextStatus = (request.returnCondition() == AssetCondition.DAMAGED || hasActiveMaintenance)
                ? AssetStatus.IN_REPAIR
                : AssetStatus.AVAILABLE;

        asset.setCondition(request.returnCondition());
        asset.setCurrentEmployee(null);
        asset.setStatus(nextStatus);
        assetRepository.save(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "ASSET_RETURNED", "ASSET_ASSIGNMENT", assignment.getId(),
                String.format("Returned asset %s from %s with condition %s",
                        asset.getAssetTag(), assignment.getEmployee().getFullName(), request.returnCondition()),
                Map.of("assetStatus", AssetStatus.ASSIGNED.name()),
                Map.of("assetStatus", nextStatus.name(), "returnCondition", request.returnCondition().name()),
                clientIp
        );

        departureAccess.recordChecklistAction(assignment.getEmployee().getId(), assignment.getId(),
                "EQUIPMENT_RETURNED", actor, clientIp);

        notificationService.notifyRoles(
                ADMIN_ROLES,
                NotificationType.ASSET_RETURNED,
                "Asset Returned",
                String.format("Asset %s was returned by %s (condition: %s).",
                        asset.getAssetTag(), assignment.getEmployee().getFullName(), request.returnCondition()),
                "ASSET_ASSIGNMENT",
                assignment.getId(),
                null
        );

        return assignmentMapper.toResponse(
                assignmentRepository.findWithDetailsById(assignment.getId()).orElse(assignment));
    }

    @Transactional
    public AssignmentResponse transferAsset(
            UUID assignmentId,
            TransferAssignmentRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        Employee targetEmployee = employeeRepository.findByIdForUpdate(request.targetEmployeeId())
                .orElseThrow(() -> new ResourceNotFoundException("Employee", request.targetEmployeeId()));
        Asset asset = lockAssetForAssignment(assignmentId);
        AssetAssignment currentAssignment = loadAssignment(assignmentId);

        if (currentAssignment.getStatus() != AssignmentStatus.ACTIVE) {
            throw new BusinessRuleException("Only ACTIVE assignments can be transferred");
        }
        if (maintenanceRepository.existsByAssetIdAndStatusIn(asset.getId(), ACTIVE_MAINTENANCE_STATUSES)
                || asset.getStatus() == AssetStatus.IN_REPAIR) {
            throw new BusinessRuleException("Cannot transfer an asset undergoing active maintenance");
        }

        departureAccess.requireEligible(targetEmployee.getId());
        if (targetEmployee.getEmploymentStatus() != EmploymentStatus.ACTIVE) {
            throw new BusinessRuleException("Assets can only be transferred to ACTIVE employees");
        }
        if (targetEmployee.getId().equals(currentAssignment.getEmployee().getId())) {
            throw new BusinessRuleException("Target employee is already assigned to this asset");
        }

        LocalDate transferDate = request.transferDate() != null ? request.transferDate() : businessDate.today();
        if (transferDate.isBefore(currentAssignment.getAssignmentDate())) {
            throw new BusinessRuleException("Transfer date cannot precede original assignment date");
        }
        if (request.expectedReturnDate() != null && request.expectedReturnDate().isBefore(transferDate)) {
            throw new BusinessRuleException("Expected return date cannot precede transfer date");
        }

        AssetCondition conditionAtTransfer = request.returnCondition() != null
                ? request.returnCondition()
                : asset.getCondition();
        if (conditionAtTransfer == AssetCondition.DAMAGED) {
            throw new BusinessRuleException("Damaged assets cannot be transferred directly; return for repair instead");
        }

        User actorUser = userRepository.getReferenceById(actor.getId());

        // Close previous assignment without overwriting or deleting history.
        currentAssignment.setStatus(AssignmentStatus.TRANSFERRED);
        currentAssignment.setActualReturnDate(transferDate);
        currentAssignment.setReturnCondition(conditionAtTransfer);
        currentAssignment.setReturnNotes(trimToNull(request.returnNotes()));
        currentAssignment.setReturnedByUser(actorUser);
        assignmentRepository.saveAndFlush(currentAssignment);

        // Create a brand-new assignment record for the receiving employee.
        AssetAssignment newAssignment = new AssetAssignment();
        newAssignment.setAsset(asset);
        newAssignment.setEmployee(targetEmployee);
        newAssignment.setAssignedByUser(actorUser);
        newAssignment.setAssignmentDate(transferDate);
        newAssignment.setExpectedReturnDate(request.expectedReturnDate());
        newAssignment.setStatus(AssignmentStatus.ACTIVE);
        newAssignment.setAssignmentNotes(trimToNull(request.assignmentNotes()));
        AssetAssignment savedNew = assignmentRepository.save(newAssignment);

        asset.setCondition(conditionAtTransfer);
        asset.setCurrentEmployee(targetEmployee);
        asset.setStatus(AssetStatus.ASSIGNED);
        assetRepository.save(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "ASSET_TRANSFERRED", "ASSET_ASSIGNMENT", savedNew.getId(),
                String.format("Transferred asset %s from %s to %s",
                        asset.getAssetTag(),
                        currentAssignment.getEmployee().getFullName(),
                        targetEmployee.getFullName()),
                Map.of("previousEmployeeId", currentAssignment.getEmployee().getId().toString()),
                Map.of("newEmployeeId", targetEmployee.getId().toString()),
                clientIp
        );

        departureAccess.recordChecklistAction(currentAssignment.getEmployee().getId(), currentAssignment.getId(),
                "EQUIPMENT_TRANSFERRED", actor, clientIp);

        notificationService.notifyEmployeeIfLinked(
                targetEmployee.getId(),
                NotificationType.ASSET_ASSIGNED,
                "Asset Transferred to You",
                String.format("Asset %s (%s) has been transferred to you.", asset.getAssetTag(), asset.getName()),
                "ASSET_ASSIGNMENT",
                savedNew.getId()
        );

        return assignmentMapper.toResponse(
                assignmentRepository.findWithDetailsById(savedNew.getId()).orElse(savedNew));
    }

    @Transactional
    public AssignmentResponse extend(UUID id, ExtendAssignmentRequest request, UserPrincipal actor, String ip) {
        lockAssetForAssignment(id);
        AssetAssignment assignment = loadAssignment(id);
        LocalDate previous = assignment.getExpectedReturnDate();
        if (assignment.getStatus() != AssignmentStatus.ACTIVE || previous == null) {
            throw new BusinessRuleException("Only active assignments with a return date can be extended");
        }
        if (!request.expectedReturnDate().isAfter(previous)) {
            throw new BusinessRuleException("The new expected return date must be after the existing return date");
        }

        assignment.setExpectedReturnDate(request.expectedReturnDate());
        auditLogService.record(actor.getId(), actor.getUsername(), "ASSIGNMENT_RETURN_DATE_EXTENDED",
                "ASSET_ASSIGNMENT", id, "Extended the return date for " + assignment.getAsset().getAssetTag(),
                Map.of("expectedReturnDate", previous.toString()),
                Map.of("expectedReturnDate", request.expectedReturnDate().toString(), "reason", request.reason().strip()), ip);
        return assignmentMapper.toResponse(assignment);
    }

    @Transactional
    public void remindIfOverdue(UUID id) {
        lockAssetForAssignment(id);
        AssetAssignment assignment = loadAssignment(id);
        LocalDate dueDate = assignment.getExpectedReturnDate();
        if (assignment.getStatus() != AssignmentStatus.ACTIVE || dueDate == null
                || !dueDate.isBefore(businessDate.today()) || dueDate.equals(assignment.getOverdueReminderFor())) {
            return;
        }
        String title = "Equipment return overdue";
        String message = "%s (%s), assigned to %s, was due on %s.".formatted(
                assignment.getAsset().getAssetTag(), assignment.getAsset().getName(), assignment.getEmployee().getFullName(), dueDate);
        String key = "ASSIGNMENT_OVERDUE:" + id + ":" + dueDate;
        userRepository.findByEmployeeId(assignment.getEmployee().getId())
                .filter(user -> user.isEnabled() && !user.isLocked())
                .ifPresent(user -> notificationService.notifyUser(user, NotificationType.ASSIGNMENT_OVERDUE,
                        title, message, "ASSET_ASSIGNMENT", id, key));
        notificationService.notifyRoles(ADMIN_ROLES, NotificationType.ASSIGNMENT_OVERDUE,
                title, message, "ASSET_ASSIGNMENT", id, key);
        assignment.setOverdueReminderFor(dueDate);
    }

    private Asset lockAssetForAssignment(UUID id) {
        UUID assetId = assignmentRepository.findAssetIdById(id)
                .orElseThrow(() -> new ResourceNotFoundException("AssetAssignment", id));
        return assetRepository.findByIdForUpdate(assetId)
                .orElseThrow(() -> new ResourceNotFoundException("Asset", assetId));
    }

    private AssetAssignment loadAssignment(UUID id) {
        return assignmentRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("AssetAssignment", id));
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
