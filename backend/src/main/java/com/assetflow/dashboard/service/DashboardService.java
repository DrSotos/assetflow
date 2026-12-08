package com.assetflow.dashboard.service;

import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.mapper.AssetMapper;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.dto.AuditLogResponse;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.config.AppProperties;
import com.assetflow.config.BusinessDate;
import com.assetflow.dashboard.dto.DashboardDtos.AssetStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.AssignmentStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.CategoryMaintenanceSummary;
import com.assetflow.dashboard.dto.DashboardDtos.DashboardOverviewResponse;
import com.assetflow.dashboard.dto.DashboardDtos.LabelCount;
import com.assetflow.dashboard.dto.DashboardDtos.LicenseStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.MaintenanceStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.MonthlyTrend;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.employee.repository.EmployeeSpecifications;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.mapper.LicenseMapper;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.maintenance.dto.MaintenanceResponse;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.mapper.MaintenanceMapper;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.maintenance.repository.MaintenanceSpecifications;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Service
@RequiredArgsConstructor
public class DashboardService {

    private static final List<MaintenanceStatus> PENDING_MAINTENANCE =
            List.of(MaintenanceStatus.REPORTED, MaintenanceStatus.IN_PROGRESS);

    private final AssetRepository assetRepository;
    private final EmployeeRepository employeeRepository;
    private final AssetAssignmentRepository assignmentRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final SoftwareLicenseRepository licenseRepository;
    private final AuditLogService auditLogService;
    private final AssetMapper assetMapper;
    private final AssignmentMapper assignmentMapper;
    private final MaintenanceMapper maintenanceMapper;
    private final LicenseMapper licenseMapper;
    private final AppProperties appProperties;
    private final BusinessDate businessDate;

    @Transactional(readOnly = true)
    public DashboardOverviewResponse getOverview(UserPrincipal currentUser) {
        LocalDate today = LocalDate.now();
        LocalDate licenseHorizon = today.plusDays(appProperties.notifications().licenseWarningDays());
        LocalDate warrantyHorizon = today.plusDays(appProperties.notifications().warrantyWarningDays());

        long totalAssets = assetRepository.count();
        long availableAssets = assetRepository.countByStatus(AssetStatus.AVAILABLE);
        long assignedAssets = assetRepository.countByStatus(AssetStatus.ASSIGNED);
        long inRepairAssets = assetRepository.countByStatus(AssetStatus.IN_REPAIR);
        long retiredAssets = assetRepository.countByStatus(AssetStatus.RETIRED);
        boolean canReadEmployees = currentUser.hasPermission("EMPLOYEE_READ");
        boolean canReadDepartures = canReadEmployees
                && (currentUser.hasPermission("OFFBOARDING_MANAGE") || currentUser.hasPermission("OFFBOARDING_QUEUE"));
        Long totalEmployees = canReadEmployees ? employeeRepository.count() : null;
        Long activeEmployees = canReadEmployees
                ? employeeRepository.count(EmployeeSpecifications.withFilters(null, null, EmploymentStatus.ACTIVE)) : null;
        Long openOffboardings = canReadDepartures ? employeeRepository.count(EmployeeSpecifications.openOffboarding()) : null;
        long activeLicenses = licenseRepository.countByStatus(LicenseStatus.ACTIVE);
        long expiringLicensesCount = licenseRepository.countExpiringBetween(today, licenseHorizon);
        long expiringWarrantiesCount = assetRepository.countWarrantiesExpiringBetween(today, warrantyHorizon);
        long pendingMaintenance = maintenanceRepository.countByStatusIn(PENDING_MAINTENANCE);

        var recentAssignments = assignmentRepository.findAllByOrderByCreatedAtDesc(PageRequest.of(0, 5))
                .getContent().stream()
                .map(assignmentMapper::toResponse)
                .toList();

        Specification<MaintenanceRecord> maintenanceScope = currentUser.hasPermission("MAINTENANCE_READ_ALL")
                ? null : MaintenanceSpecifications.withFilters(null, null, null, currentUser.getId());
        var recentMaintenance = currentUser.hasPermission("MAINTENANCE_READ") ? maintenanceRepository.findAll(
                        maintenanceScope, PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt")))
                .getContent().stream()
                .map(maintenanceMapper::toResponse)
                .toList() : List.<MaintenanceResponse>of();

        var upcomingLicenses = licenseRepository.findExpiringBetween(today, licenseHorizon).stream()
                .limit(5)
                .map(l -> licenseMapper.toResponse(l, false))
                .toList();

        var upcomingWarranties = assetRepository.findWarrantiesExpiringBetween(today, warrantyHorizon).stream()
                .limit(5)
                .map(assetMapper::toResponse)
                .toList();

        List<AuditLogResponse> recentActivities = currentUser.hasPermission("AUDIT_READ")
                ? auditLogService.findAll(null, null, null, null, null, null,
                        PageRequest.of(0, 8, Sort.by(Sort.Direction.DESC, "createdAt"))).content()
                : List.of();

        return new DashboardOverviewResponse(
                totalAssets,
                availableAssets,
                assignedAssets,
                inRepairAssets,
                retiredAssets,
                totalEmployees,
                activeEmployees,
                openOffboardings,
                activeLicenses,
                expiringLicensesCount,
                expiringWarrantiesCount,
                pendingMaintenance,
                assignmentRepository.countByStatusAndExpectedReturnDateBefore(AssignmentStatus.ACTIVE, businessDate.today()),
                recentAssignments,
                recentMaintenance,
                upcomingLicenses,
                upcomingWarranties,
                recentActivities
        );
    }

    @Transactional(readOnly = true)
    public AssetStatisticsResponse getAssetStatistics() {
        return new AssetStatisticsResponse(
                assetRepository.count(),
                toLabelCounts(assetRepository.countByCategory()),
                toLabelCounts(assetRepository.countGroupedByStatus()),
                toLabelCounts(assetRepository.countByDepartment()),
                toLabelCounts(assetRepository.countByLocation())
        );
    }

    @Transactional(readOnly = true)
    public AssignmentStatisticsResponse getAssignmentStatistics() {
        LocalDate twelveMonthsAgo = LocalDate.now().minusMonths(11).withDayOfMonth(1);
        long total = assignmentRepository.count();
        long active = assignmentRepository.findByStatusOrderByCreatedAtDesc(
                AssignmentStatus.ACTIVE, PageRequest.of(0, 1)).getTotalElements();
        List<MonthlyTrend> trends = assignmentRepository.countMonthlyAssignmentsSince(twelveMonthsAgo).stream()
                .map(row -> new MonthlyTrend(String.valueOf(row[0]), ((Number) row[1]).longValue()))
                .toList();
        return new AssignmentStatisticsResponse(active, Math.max(0, total - active), trends);
    }

    @Transactional(readOnly = true)
    public MaintenanceStatisticsResponse getMaintenanceStatistics() {
        long pending = maintenanceRepository.countByStatusIn(PENDING_MAINTENANCE);
        BigDecimal totalCost = maintenanceRepository.sumCompletedRepairCosts();
        List<CategoryMaintenanceSummary> byCategory = maintenanceRepository.summarizeByAssetCategory().stream()
                .map(row -> new CategoryMaintenanceSummary(
                        String.valueOf(row[0]),
                        ((Number) row[1]).longValue(),
                        (BigDecimal) row[2]))
                .toList();
        return new MaintenanceStatisticsResponse(
                pending,
                totalCost,
                toLabelCounts(maintenanceRepository.countGroupedByStatus()),
                toLabelCounts(maintenanceRepository.countOpenByPriority()),
                byCategory
        );
    }

    @Transactional(readOnly = true)
    public LicenseStatisticsResponse getLicenseStatistics() {
        LocalDate today = LocalDate.now();
        LocalDate horizon = today.plusDays(appProperties.notifications().licenseWarningDays());
        long activeCount = licenseRepository.countByStatus(LicenseStatus.ACTIVE);
        long expiringCount = licenseRepository.countExpiringBetween(today, horizon);
        List<Object[]> sums = licenseRepository.summarizeSeatUtilization();
        long totalSeats = 0L;
        long allocatedSeats = 0L;
        if (!sums.isEmpty()) {
            Object[] row = sums.get(0);
            totalSeats = ((Number) row[0]).longValue();
            allocatedSeats = ((Number) row[1]).longValue();
        }
        return new LicenseStatisticsResponse(
                activeCount,
                expiringCount,
                totalSeats,
                allocatedSeats,
                Math.max(0L, totalSeats - allocatedSeats)
        );
    }

    private List<LabelCount> toLabelCounts(List<Object[]> rows) {
        return rows.stream()
                .map(row -> new LabelCount(String.valueOf(row[0]), ((Number) row[1]).longValue()))
                .toList();
    }
}
