package com.assetflow.maintenance.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ForbiddenException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.maintenance.dto.CompleteMaintenanceRequest;
import com.assetflow.maintenance.dto.MaintenanceCreateRequest;
import com.assetflow.maintenance.dto.MaintenanceResponse;
import com.assetflow.maintenance.dto.MaintenanceStatusUpdateRequest;
import com.assetflow.maintenance.dto.MaintenanceUpdateRequest;
import com.assetflow.maintenance.entity.MaintenancePriority;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.mapper.MaintenanceMapper;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.maintenance.repository.MaintenanceSpecifications;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.notification.service.NotificationService;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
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
public class MaintenanceService {

    private static final List<MaintenanceStatus> ACTIVE_STATUSES =
            List.of(MaintenanceStatus.REPORTED, MaintenanceStatus.IN_PROGRESS);
    private static final Set<RoleName> ADMIN_ROLES = Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN);
    private static final Set<RoleName> TECH_AND_ADMIN_ROLES =
            Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN, RoleName.IT_TECHNICIAN);

    private final MaintenanceRepository maintenanceRepository;
    private final AssetRepository assetRepository;
    private final AssetAssignmentRepository assignmentRepository;
    private final UserRepository userRepository;
    private final MaintenanceMapper maintenanceMapper;
    private final AuditLogService auditLogService;
    private final NotificationService notificationService;

    @Transactional(readOnly = true)
    public PageResponse<MaintenanceResponse> findAll(
            MaintenanceStatus status,
            MaintenancePriority priority,
            UUID assetId,
            UUID technicianId,
            Pageable pageable
    ) {
        Page<MaintenanceRecord> page = maintenanceRepository.findAll(
                MaintenanceSpecifications.withFilters(status, priority, assetId, technicianId), pageable);
        return PageResponse.from(page, maintenanceMapper::toResponse);
    }

    public record TechnicianOption(UUID id, String username) {}

    @Transactional(readOnly = true)
    public PageResponse<TechnicianOption> technicians(String search, Pageable pageable) {
        return PageResponse.from(userRepository.findTechnicians(RoleName.IT_TECHNICIAN, search.strip(), pageable),
                user -> new TechnicianOption(user.getId(), user.getUsername()));
    }

    @Transactional(readOnly = true)
    public MaintenanceResponse findById(UUID id, UserPrincipal actor) {
        MaintenanceRecord record = maintenanceRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MaintenanceRecord", id));
        requireTechnicianScope(record, actor);
        return maintenanceMapper.toResponse(record);
    }

    @Transactional
    public MaintenanceResponse create(MaintenanceCreateRequest request, UserPrincipal actor, String clientIp) {
        Asset asset = assetRepository.findByIdForUpdate(request.assetId())
                .orElseThrow(() -> new ResourceNotFoundException("Asset", request.assetId()));

        if (asset.getStatus() == AssetStatus.RETIRED || asset.getStatus() == AssetStatus.LOST) {
            throw new BusinessRuleException("Cannot create maintenance request for a " + asset.getStatus() + " asset");
        }

        User reportedBy = userRepository.getReferenceById(actor.getId());
        if (request.assignedTechnicianId() != null && !actor.hasPermission("MAINTENANCE_ASSIGN")
                && !actor.getId().equals(request.assignedTechnicianId())) {
            throw new ForbiddenException("You do not have permission to assign technicians");
        }
        User technician = resolveTechnician(request.assignedTechnicianId());

        MaintenanceRecord record = new MaintenanceRecord();
        record.setAsset(asset);
        record.setIssueTitle(request.issueTitle().trim());
        record.setIssueDescription(request.issueDescription().trim());
        record.setReportedByUser(reportedBy);
        record.setAssignedTechnician(technician);
        record.setReportedDate(request.reportedDate() != null ? request.reportedDate() : LocalDate.now());
        record.setStatus(MaintenanceStatus.REPORTED);
        record.setPriority(request.priority());
        record.setRepairProvider(trimToNull(request.repairProvider()));
        record.setRepairCost(request.repairCost());

        MaintenanceRecord saved = maintenanceRepository.save(record);

        AssetStatus previousAssetStatus = asset.getStatus();
        asset.setStatus(AssetStatus.IN_REPAIR);
        assetRepository.save(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "MAINTENANCE_CREATED", "MAINTENANCE", saved.getId(),
                "Reported maintenance issue for asset " + asset.getAssetTag() + ": " + saved.getIssueTitle(),
                Map.of("assetStatus", previousAssetStatus.name()),
                Map.of("assetStatus", AssetStatus.IN_REPAIR.name(), "priority", saved.getPriority().name()),
                clientIp
        );

        notificationService.notifyRoles(
                ADMIN_ROLES,
                NotificationType.MAINTENANCE_REQUESTED,
                "New Maintenance Request (" + saved.getPriority() + ")",
                String.format("Maintenance reported for %s: %s", asset.getAssetTag(), saved.getIssueTitle()),
                "MAINTENANCE",
                saved.getId(),
                null
        );

        notifyAssignedTechnician(saved, technician);
        return maintenanceMapper.toResponse(
                maintenanceRepository.findWithDetailsById(saved.getId()).orElse(saved));
    }

    @Transactional
    public MaintenanceResponse update(UUID id, MaintenanceUpdateRequest request, UserPrincipal actor, String clientIp) {
        lockAssetForMaintenance(id);
        MaintenanceRecord record = maintenanceRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MaintenanceRecord", id));

        if (record.getStatus() == MaintenanceStatus.COMPLETED || record.getStatus() == MaintenanceStatus.CANCELLED) {
            throw new BusinessRuleException("Cannot modify a " + record.getStatus() + " maintenance record");
        }

        record.setIssueTitle(request.issueTitle().trim());
        record.setIssueDescription(request.issueDescription().trim());
        record.setPriority(request.priority());
        User formerTechnician = record.getAssignedTechnician();
        User technician = resolveTechnician(request.assignedTechnicianId());
        record.setAssignedTechnician(technician);
        record.setStartDate(request.startDate());
        record.setRepairProvider(trimToNull(request.repairProvider()));
        record.setRepairCost(request.repairCost());
        record.setResolutionNotes(trimToNull(request.resolutionNotes()));

        MaintenanceRecord saved = maintenanceRepository.save(record);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "MAINTENANCE_UPDATED", "MAINTENANCE", saved.getId(),
                "Updated maintenance record for asset " + saved.getAsset().getAssetTag(),
                null, Map.of("status", saved.getStatus().name(), "priority", saved.getPriority().name()), clientIp
        );

        if (technician != null && (formerTechnician == null || !technician.getId().equals(formerTechnician.getId()))) {
            notifyAssignedTechnician(saved, technician);
        }
        return maintenanceMapper.toResponse(
                maintenanceRepository.findWithDetailsById(saved.getId()).orElse(saved));
    }

    private void notifyAssignedTechnician(MaintenanceRecord record, User technician) {
        if (technician != null && technician.getRoles().stream().noneMatch(role -> ADMIN_ROLES.contains(role.getName()))) {
            notificationService.notifyUser(technician, NotificationType.MAINTENANCE_REQUESTED,
                    "Maintenance assigned", record.getIssueTitle(), "MAINTENANCE", record.getId(), null);
        }
    }

    @Transactional
    public MaintenanceResponse updateStatus(
            UUID id,
            MaintenanceStatusUpdateRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        Asset asset = lockAssetForMaintenance(id);
        MaintenanceRecord record = maintenanceRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MaintenanceRecord", id));
        requireTechnicianScope(record, actor);

        MaintenanceStatus previousStatus = record.getStatus();
        MaintenanceStatus targetStatus = request.status();

        if (previousStatus == MaintenanceStatus.COMPLETED || previousStatus == MaintenanceStatus.CANCELLED) {
            throw new BusinessRuleException("Cannot transition maintenance out of terminal status " + previousStatus);
        }
        if (targetStatus == MaintenanceStatus.COMPLETED) {
            throw new BusinessRuleException("Use the completion endpoint to complete maintenance with post-repair condition");
        }

        if (targetStatus == MaintenanceStatus.IN_PROGRESS && record.getStartDate() == null) {
            record.setStartDate(LocalDate.now());
        }

        record.setStatus(targetStatus);
        maintenanceRepository.save(record);

        if (targetStatus == MaintenanceStatus.CANCELLED) {
            boolean otherActive = maintenanceRepository.existsByAssetIdAndIdNotAndStatusIn(
                    asset.getId(), id, ACTIVE_STATUSES);
            if (!otherActive) {
                boolean hasActiveAssignment = assignmentRepository.existsByAssetIdAndStatus(
                        asset.getId(), AssignmentStatus.ACTIVE);
                asset.setStatus(hasActiveAssignment ? AssetStatus.ASSIGNED : AssetStatus.AVAILABLE);
            } else {
                asset.setStatus(AssetStatus.IN_REPAIR);
            }
            assetRepository.save(asset);
        }

        auditLogService.record(
                actor.getId(), actor.getUsername(), "MAINTENANCE_STATUS_UPDATED", "MAINTENANCE", record.getId(),
                "Changed maintenance status from " + previousStatus + " to " + targetStatus,
                Map.of("status", previousStatus.name()), Map.of("status", targetStatus.name()), clientIp
        );

        return maintenanceMapper.toResponse(
                maintenanceRepository.findWithDetailsById(id).orElse(record));
    }

    @Transactional
    public MaintenanceResponse complete(
            UUID id,
            CompleteMaintenanceRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        Asset asset = lockAssetForMaintenance(id);
        MaintenanceRecord record = maintenanceRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("MaintenanceRecord", id));
        requireTechnicianScope(record, actor);

        if (!ACTIVE_STATUSES.contains(record.getStatus())) {
            throw new BusinessRuleException("Only REPORTED or IN_PROGRESS maintenance records can be completed");
        }

        LocalDate completionDate = request.completionDate() != null ? request.completionDate() : LocalDate.now();
        if (completionDate.isBefore(record.getReportedDate())) {
            throw new BusinessRuleException("Completion date cannot precede reported date");
        }

        boolean otherActive = maintenanceRepository.existsByAssetIdAndIdNotAndStatusIn(
                asset.getId(), id, ACTIVE_STATUSES);
        boolean hasActiveAssignment = assignmentRepository.existsByAssetIdAndStatus(
                asset.getId(), AssignmentStatus.ACTIVE);

        if (!otherActive && request.postRepairCondition() == AssetCondition.DAMAGED && hasActiveAssignment) {
            throw new BusinessRuleException(
                    "Return the active asset assignment before completing unrepairable maintenance as DAMAGED");
        }

        record.setStatus(MaintenanceStatus.COMPLETED);
        record.setCompletionDate(completionDate);
        if (request.repairCost() != null) {
            record.setRepairCost(request.repairCost());
        }
        record.setPostRepairCondition(request.postRepairCondition());
        record.setResolutionNotes(trimToNull(request.resolutionNotes()));
        maintenanceRepository.save(record);

        if (otherActive) {
            asset.setStatus(AssetStatus.IN_REPAIR);
        } else {
            asset.setCondition(request.postRepairCondition());
            if (request.postRepairCondition() == AssetCondition.DAMAGED) {
                asset.setStatus(AssetStatus.RETIRED);
                asset.setRetiredAt(Instant.now());
            } else {
                asset.setStatus(hasActiveAssignment ? AssetStatus.ASSIGNED : AssetStatus.AVAILABLE);
            }
        }
        assetRepository.save(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "MAINTENANCE_COMPLETED", "MAINTENANCE", record.getId(),
                String.format("Completed maintenance for asset %s (condition: %s, new status: %s)",
                        asset.getAssetTag(), request.postRepairCondition(), asset.getStatus()),
                null,
                Map.of("postRepairCondition", request.postRepairCondition().name(),
                        "assetStatus", asset.getStatus().name()),
                clientIp
        );

        notificationService.notifyRoles(
                Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN),
                NotificationType.MAINTENANCE_COMPLETED,
                "Maintenance Completed",
                String.format("Maintenance completed for %s. Asset status is now %s.",
                        asset.getAssetTag(), asset.getStatus()),
                "MAINTENANCE",
                record.getId(),
                null
        );

        if (asset.getCurrentEmployee() != null) {
            notificationService.notifyEmployeeIfLinked(
                    asset.getCurrentEmployee().getId(),
                    NotificationType.MAINTENANCE_COMPLETED,
                    "Your Asset Repair Is Complete",
                    String.format("Maintenance for %s (%s) has been completed.",
                            asset.getAssetTag(), asset.getName()),
                    "MAINTENANCE",
                    record.getId()
            );
        }

        return maintenanceMapper.toResponse(
                maintenanceRepository.findWithDetailsById(id).orElse(record));
    }

    private void requireTechnicianScope(MaintenanceRecord record, UserPrincipal actor) {
        if (!actor.hasPermission("MAINTENANCE_READ_ALL")
                && (record.getAssignedTechnician() == null || !actor.getId().equals(record.getAssignedTechnician().getId()))) {
            throw new ForbiddenException("This maintenance record is outside your assignment scope");
        }
    }

    private Asset lockAssetForMaintenance(UUID maintenanceId) {
        UUID assetId = maintenanceRepository.findAssetIdById(maintenanceId)
                .orElseThrow(() -> new ResourceNotFoundException("MaintenanceRecord", maintenanceId));
        return assetRepository.findByIdForUpdate(assetId)
                .orElseThrow(() -> new ResourceNotFoundException("Asset", assetId));
    }

    private User resolveTechnician(UUID technicianId) {
        if (technicianId == null) {
            return null;
        }
        User technician = userRepository.findWithRolesAndPermissionsById(technicianId)
                .orElseThrow(() -> new ResourceNotFoundException("Technician user", technicianId));
        if (!technician.isEnabled() || technician.isLocked()
                || technician.getRoles().stream().noneMatch(role -> TECH_AND_ADMIN_ROLES.contains(role.getName()))) {
            throw new BusinessRuleException("Select an enabled IT technician or administrator");
        }
        return technician;
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
