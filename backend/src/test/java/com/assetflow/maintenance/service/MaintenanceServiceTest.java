package com.assetflow.maintenance.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.maintenance.dto.CompleteMaintenanceRequest;
import com.assetflow.maintenance.dto.MaintenanceStatusUpdateRequest;
import com.assetflow.maintenance.entity.MaintenancePriority;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.mapper.MaintenanceMapper;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.notification.service.NotificationService;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MaintenanceServiceTest {

    @Mock
    private MaintenanceRepository maintenanceRepository;
    @Mock
    private AssetRepository assetRepository;
    @Mock
    private AssetAssignmentRepository assignmentRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditLogService auditLogService;
    @Mock
    private NotificationService notificationService;

    private MaintenanceService maintenanceService;
    private UserPrincipal techPrincipal;
    private Asset asset;
    private MaintenanceRecord record;

    @BeforeEach
    void setUp() {
        maintenanceService = new MaintenanceService(
                maintenanceRepository, assetRepository, assignmentRepository,
                userRepository, new MaintenanceMapper(), auditLogService, notificationService
        );

        Role role = new Role();
        role.setName(RoleName.IT_TECHNICIAN);
        User tech = new User();
        tech.setId(UUID.randomUUID());
        tech.setUsername("tech");
        tech.setEmail("tech@assetflow.local");
        tech.setPasswordHash("x");
        tech.setRoles(Set.of(role));
        techPrincipal = UserPrincipal.from(tech);

        asset = new Asset();
        asset.setId(UUID.randomUUID());
        asset.setAssetTag("AF-MON-001");
        asset.setName("Dell 27 4K");
        asset.setCondition(AssetCondition.DAMAGED);
        asset.setStatus(AssetStatus.IN_REPAIR);

        record = new MaintenanceRecord();
        record.setId(UUID.randomUUID());
        record.setAsset(asset);
        record.setIssueTitle("Power board failure");
        record.setIssueDescription("No power");
        record.setReportedByUser(tech);
        record.setAssignedTechnician(tech);
        record.setReportedDate(LocalDate.now().minusDays(2));
        record.setStatus(MaintenanceStatus.IN_PROGRESS);
        record.setPriority(MaintenancePriority.HIGH);
        when(maintenanceRepository.findAssetIdById(record.getId())).thenReturn(Optional.of(asset.getId()));
    }

    @Test
    void shouldRestoreAssetToAvailableWhenMaintenanceCompletesWithoutActiveAssignment() {
        when(maintenanceRepository.findWithDetailsById(record.getId())).thenReturn(Optional.of(record));
        when(assetRepository.findByIdForUpdate(asset.getId())).thenReturn(Optional.of(asset));
        when(maintenanceRepository.existsByAssetIdAndIdNotAndStatusIn(any(), any(), any())).thenReturn(false);
        when(assignmentRepository.existsByAssetIdAndStatus(asset.getId(), AssignmentStatus.ACTIVE)).thenReturn(false);

        var response = maintenanceService.complete(
                record.getId(),
                new CompleteMaintenanceRequest(LocalDate.now(), new BigDecimal("140.00"),
                        AssetCondition.GOOD, "Replaced power supply"),
                techPrincipal, "127.0.0.1"
        );

        assertThat(response.status()).isEqualTo(MaintenanceStatus.COMPLETED);
        assertThat(asset.getStatus()).isEqualTo(AssetStatus.AVAILABLE);
        assertThat(asset.getCondition()).isEqualTo(AssetCondition.GOOD);
    }

    @Test
    void shouldRetireUnassignedAssetWhenCompletedAsDamaged() {
        when(maintenanceRepository.findWithDetailsById(record.getId())).thenReturn(Optional.of(record));
        when(assetRepository.findByIdForUpdate(asset.getId())).thenReturn(Optional.of(asset));
        when(maintenanceRepository.existsByAssetIdAndIdNotAndStatusIn(any(), any(), any())).thenReturn(false);
        when(assignmentRepository.existsByAssetIdAndStatus(asset.getId(), AssignmentStatus.ACTIVE)).thenReturn(false);

        maintenanceService.complete(
                record.getId(),
                new CompleteMaintenanceRequest(LocalDate.now(), BigDecimal.ZERO,
                        AssetCondition.DAMAGED, "Beyond economical repair"),
                techPrincipal, "127.0.0.1"
        );

        assertThat(asset.getStatus()).isEqualTo(AssetStatus.RETIRED);
        assertThat(asset.getRetiredAt()).isNotNull();
    }

    @Test
    void shouldStayInRepairWhenCompletingOneOfTwoOpenTickets() {
        when(maintenanceRepository.findWithDetailsById(record.getId())).thenReturn(Optional.of(record));
        when(assetRepository.findByIdForUpdate(asset.getId())).thenReturn(Optional.of(asset));
        when(maintenanceRepository.existsByAssetIdAndIdNotAndStatusIn(any(), any(), any())).thenReturn(true);

        assertThat(maintenanceService.complete(record.getId(),
                new CompleteMaintenanceRequest(LocalDate.now(), null, AssetCondition.GOOD, null),
                techPrincipal, "127.0.0.1").status()).isEqualTo(MaintenanceStatus.COMPLETED);
        assertThat(asset.getStatus()).isEqualTo(AssetStatus.IN_REPAIR);
    }

    @Test
    void shouldStayInRepairAfterFirstCancellationAndRestoreAssignmentAfterLast() {
        when(maintenanceRepository.findWithDetailsById(record.getId())).thenReturn(Optional.of(record));
        when(assetRepository.findByIdForUpdate(asset.getId())).thenReturn(Optional.of(asset));
        when(maintenanceRepository.existsByAssetIdAndIdNotAndStatusIn(any(), any(), any())).thenReturn(true);
        var cancel = new MaintenanceStatusUpdateRequest(MaintenanceStatus.CANCELLED);

        maintenanceService.updateStatus(record.getId(), cancel, techPrincipal, "127.0.0.1");
        assertThat(asset.getStatus()).isEqualTo(AssetStatus.IN_REPAIR);

        MaintenanceRecord last = new MaintenanceRecord();
        last.setId(UUID.randomUUID());
        last.setStatus(MaintenanceStatus.REPORTED);
        last.setAsset(asset);
        last.setReportedByUser(record.getReportedByUser());
        last.setAssignedTechnician(record.getAssignedTechnician());
        when(maintenanceRepository.findAssetIdById(last.getId())).thenReturn(Optional.of(asset.getId()));
        when(maintenanceRepository.findWithDetailsById(last.getId())).thenReturn(Optional.of(last));
        when(maintenanceRepository.existsByAssetIdAndIdNotAndStatusIn(
                eq(asset.getId()), eq(last.getId()), any()))
                .thenReturn(false);
        when(assignmentRepository.existsByAssetIdAndStatus(asset.getId(), AssignmentStatus.ACTIVE)).thenReturn(true);

        maintenanceService.updateStatus(last.getId(), cancel, techPrincipal, "127.0.0.1");
        assertThat(asset.getStatus()).isEqualTo(AssetStatus.ASSIGNED);
    }
}
