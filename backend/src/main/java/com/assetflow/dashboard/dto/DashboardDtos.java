package com.assetflow.dashboard.dto;

import com.assetflow.asset.dto.AssetResponse;
import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.audit.dto.AuditLogResponse;
import com.assetflow.license.dto.SoftwareLicenseResponse;
import com.assetflow.maintenance.dto.MaintenanceResponse;

import java.math.BigDecimal;
import java.util.List;

public final class DashboardDtos {

    private DashboardDtos() {
    }

    public record LabelCount(String label, long count) {
    }

    public record MonthlyTrend(String month, long count) {
    }

    public record CategoryMaintenanceSummary(String category, long count, BigDecimal totalCost) {
    }

    public record DashboardOverviewResponse(
            long totalAssets,
            long availableAssets,
            long assignedAssets,
            long inRepairAssets,
            long retiredAssets,
            Long totalEmployees,
            Long currentWorkforce,
            Long activeEmployees,
            Long employeesOnLeave,
            Long inactiveEmployees,
            Long openOffboardings,
            long activeSoftwareLicenses,
            long licensesNearingExpiration,
            long warrantiesNearingExpiration,
            long pendingMaintenanceRequests,
            long overdueAssignments,
            List<AssignmentResponse> recentAssignments,
            List<MaintenanceResponse> recentMaintenanceActivities,
            List<SoftwareLicenseResponse> upcomingLicenseExpirations,
            List<AssetResponse> upcomingWarrantyExpirations,
            List<AuditLogResponse> recentSystemActivities
    ) {
    }

    public record AssetStatisticsResponse(
            long totalAssets,
            List<LabelCount> byCategory,
            List<LabelCount> byStatus,
            List<LabelCount> byDepartment,
            List<LabelCount> byLocation
    ) {
    }

    public record AssignmentStatisticsResponse(
            long activeAssignments,
            long historicalAssignments,
            List<MonthlyTrend> monthlyTrends
    ) {
    }

    public record MaintenanceStatisticsResponse(
            long pendingCount,
            BigDecimal totalCompletedCost,
            List<LabelCount> byStatus,
            List<LabelCount> openByPriority,
            List<CategoryMaintenanceSummary> byCategory
    ) {
    }

    public record LicenseStatisticsResponse(
            long activeLicenses,
            long expiringSoonCount,
            long totalPurchasedSeats,
            long allocatedSeats,
            long availableSeats
    ) {
    }
}
