package com.assetflow.dashboard.service;

import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.mapper.AssetMapper;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.dto.AuditLogResponse;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.config.AppProperties;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.service.WorkforceService;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.mapper.LicenseMapper;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import com.assetflow.maintenance.mapper.MaintenanceMapper;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Permission;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.common.crypto.AesGcmEncryptionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.ArgumentMatchers;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DashboardServiceTest {

    @Mock
    private AssetRepository assetRepository;
    @Mock
    private EmployeeRepository employeeRepository;
    @Mock
    private AssetAssignmentRepository assignmentRepository;
    @Mock
    private MaintenanceRepository maintenanceRepository;
    @Mock
    private SoftwareLicenseRepository licenseRepository;
    @Mock
    private AuditLogService auditLogService;

    private DashboardService dashboardService;
    private UserPrincipal superAdmin;
    private UserPrincipal itAdmin;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(
                null,
                new AppProperties.SecurityProperties("MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=", null),
                new AppProperties.NotificationProperties(30, 30, 2)
        );
        AesGcmEncryptionService encryptionService = new AesGcmEncryptionService(props);
        ReflectionTestUtils.invokeMethod(encryptionService, "init");

        dashboardService = new DashboardService(
                assetRepository, new WorkforceService(employeeRepository), assignmentRepository,
                maintenanceRepository, licenseRepository, auditLogService,
                new AssetMapper(props), new AssignmentMapper(), new MaintenanceMapper(),
                new LicenseMapper(encryptionService, props), props, new com.assetflow.config.BusinessDate("UTC")
        );

        Permission auditRead = new Permission();
        auditRead.setCode("AUDIT_READ");
        Permission maintenanceRead = new Permission();
        maintenanceRead.setCode("MAINTENANCE_READ");
        Permission maintenanceReadAll = new Permission();
        maintenanceReadAll.setCode("MAINTENANCE_READ_ALL");
        Permission employeeRead = new Permission();
        employeeRead.setCode("EMPLOYEE_READ");
        Permission offboardingQueue = new Permission();
        offboardingQueue.setCode("OFFBOARDING_QUEUE");
        Role superAdminRole = new Role();
        superAdminRole.setName(RoleName.SUPER_ADMIN);
        superAdminRole.setPermissions(Set.of(auditRead, maintenanceRead, maintenanceReadAll, employeeRead, offboardingQueue));

        User saUser = new User();
        saUser.setId(UUID.randomUUID());
        saUser.setUsername("admin");
        saUser.setEmail("admin@assetflow.local");
        saUser.setPasswordHash("x");
        saUser.setRoles(Set.of(superAdminRole));
        superAdmin = UserPrincipal.from(saUser);

        Role itRole = new Role();
        itRole.setName(RoleName.IT_ADMIN);
        itRole.setPermissions(Set.of(maintenanceRead, maintenanceReadAll));
        User itUser = new User();
        itUser.setId(UUID.randomUUID());
        itUser.setUsername("it.admin");
        itUser.setEmail("it.admin@assetflow.local");
        itUser.setPasswordHash("x");
        itUser.setRoles(Set.of(itRole));
        itAdmin = UserPrincipal.from(itUser);
    }

    @Test
    void shouldAggregateOverviewCountsFromDatabaseAndIncludeAuditForSuperAdmin() {
        when(assetRepository.count()).thenReturn(20L);
        when(assetRepository.countByStatus(AssetStatus.AVAILABLE)).thenReturn(8L);
        when(assetRepository.countByStatus(AssetStatus.ASSIGNED)).thenReturn(9L);
        when(assetRepository.countByStatus(AssetStatus.IN_REPAIR)).thenReturn(2L);
        when(assetRepository.countByStatus(AssetStatus.RETIRED)).thenReturn(1L);
        when(employeeRepository.count(ArgumentMatchers.<Specification<Employee>>any())).thenReturn(12L, 1L, 2L, 3L);
        when(licenseRepository.countByStatus(LicenseStatus.ACTIVE)).thenReturn(4L);
        when(licenseRepository.countExpiringBetween(any(), any())).thenReturn(1L);
        when(assetRepository.countWarrantiesExpiringBetween(any(), any())).thenReturn(2L);
        when(maintenanceRepository.countByStatusIn(any())).thenReturn(3L);

        when(assignmentRepository.findAllByOrderByCreatedAtDesc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(maintenanceRepository.findAll(ArgumentMatchers.<Specification<MaintenanceRecord>>isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(licenseRepository.findExpiringBetween(any(), any())).thenReturn(List.of());
        when(assetRepository.findWarrantiesExpiringBetween(any(), any())).thenReturn(List.of());

        AuditLogResponse auditEntry = new AuditLogResponse(
                UUID.randomUUID(), superAdmin.getId(), "admin", "ASSET_CREATED",
                "ASSET", UUID.randomUUID(), "Created asset", null, null, null, Instant.now());
        when(auditLogService.findAll(any(), any(), any(), any(), any(), any(), any(Pageable.class)))
                .thenReturn(new PageResponse<>(List.of(auditEntry), 0, 8, 1, 1, true, true));

        var overview = dashboardService.getOverview(superAdmin);

        assertThat(overview.totalAssets()).isEqualTo(20L);
        assertThat(overview.availableAssets()).isEqualTo(8L);
        assertThat(overview.pendingMaintenanceRequests()).isEqualTo(3L);
        assertThat(overview.totalEmployees()).isEqualTo(15L);
        assertThat(overview.currentWorkforce()).isEqualTo(13L);
        assertThat(overview.activeEmployees()).isEqualTo(12L);
        assertThat(overview.employeesOnLeave()).isEqualTo(1L);
        assertThat(overview.inactiveEmployees()).isEqualTo(2L);
        assertThat(overview.openOffboardings()).isEqualTo(3L);
        assertThat(overview.recentSystemActivities()).hasSize(1);
    }

    @Test
    void shouldHideAuditActivitiesFromNonAuditAuthorizedUsers() {
        when(assignmentRepository.findAllByOrderByCreatedAtDesc(any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        when(maintenanceRepository.findAll(ArgumentMatchers.<Specification<MaintenanceRecord>>isNull(), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));

        var overview = dashboardService.getOverview(itAdmin);

        assertThat(overview.recentSystemActivities()).isEmpty();
        verify(auditLogService, never()).findAll(any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void shouldComputeLicenseSeatUtilization() {
        when(licenseRepository.countByStatus(LicenseStatus.ACTIVE)).thenReturn(3L);
        when(licenseRepository.countExpiringBetween(any(), any())).thenReturn(1L);
        when(licenseRepository.summarizeSeatUtilization())
                .thenReturn(List.<Object[]>of(new Object[]{50L, 32L}));

        var stats = dashboardService.getLicenseStatistics();

        assertThat(stats.totalPurchasedSeats()).isEqualTo(50L);
        assertThat(stats.allocatedSeats()).isEqualTo(32L);
        assertThat(stats.availableSeats()).isEqualTo(18L);
    }

    @Test
    void shouldReturnMaintenanceCostSummary() {
        when(maintenanceRepository.countByStatusIn(any())).thenReturn(2L);
        when(maintenanceRepository.sumCompletedRepairCosts()).thenReturn(new BigDecimal("450.50"));
        when(maintenanceRepository.countGroupedByStatus()).thenReturn(List.of());
        when(maintenanceRepository.countOpenByPriority()).thenReturn(List.of());
        when(maintenanceRepository.summarizeByAssetCategory()).thenReturn(List.of());

        var stats = dashboardService.getMaintenanceStatistics();

        assertThat(stats.pendingCount()).isEqualTo(2L);
        assertThat(stats.totalCompletedCost()).isEqualByComparingTo("450.50");
    }
}
