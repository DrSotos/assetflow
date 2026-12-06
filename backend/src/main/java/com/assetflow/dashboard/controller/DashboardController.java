package com.assetflow.dashboard.controller;

import com.assetflow.dashboard.dto.DashboardDtos.AssetStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.AssignmentStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.DashboardOverviewResponse;
import com.assetflow.dashboard.dto.DashboardDtos.LicenseStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.MaintenanceStatisticsResponse;
import com.assetflow.dashboard.service.DashboardService;
import com.assetflow.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/dashboard")
@PreAuthorize("hasAuthority('DASHBOARD_READ')")
@RequiredArgsConstructor
@Tag(name = "Dashboard", description = "Real-time infrastructure statistics and activity overview")
public class DashboardController {

    private final DashboardService dashboardService;

    @GetMapping("/overview")
    @Operation(summary = "Get aggregated KPI overview and recent operational activity")
    public ResponseEntity<DashboardOverviewResponse> getOverview(
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(dashboardService.getOverview(currentUser));
    }

    @GetMapping("/asset-statistics")
    @Operation(summary = "Get asset distribution by category, status, department, and location")
    public ResponseEntity<AssetStatisticsResponse> getAssetStatistics() {
        return ResponseEntity.ok(dashboardService.getAssetStatistics());
    }

    @GetMapping("/assignment-statistics")
    @Operation(summary = "Get assignment counts and monthly trends")
    public ResponseEntity<AssignmentStatisticsResponse> getAssignmentStatistics() {
        return ResponseEntity.ok(dashboardService.getAssignmentStatistics());
    }

    @GetMapping("/maintenance-statistics")
    @Operation(summary = "Get maintenance status, priority, and repair cost metrics")
    public ResponseEntity<MaintenanceStatisticsResponse> getMaintenanceStatistics() {
        return ResponseEntity.ok(dashboardService.getMaintenanceStatistics());
    }

    @GetMapping("/license-statistics")
    @Operation(summary = "Get software license utilization and expiration counts")
    public ResponseEntity<LicenseStatisticsResponse> getLicenseStatistics() {
        return ResponseEntity.ok(dashboardService.getLicenseStatistics());
    }
}
