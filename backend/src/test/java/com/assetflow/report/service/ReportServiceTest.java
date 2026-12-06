package com.assetflow.report.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCategory;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.dashboard.dto.DashboardDtos.AssetStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.LabelCount;
import com.assetflow.dashboard.dto.DashboardDtos.LicenseStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.MaintenanceStatisticsResponse;
import com.assetflow.dashboard.service.DashboardService;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.jpa.domain.Specification;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReportServiceTest {

    @Mock
    private DashboardService dashboardService;
    @Mock
    private AssetRepository assetRepository;
    @Mock
    private SoftwareLicenseRepository licenseRepository;

    @InjectMocks
    private ReportService reportService;

    @Test
    @SuppressWarnings("unchecked")
    void shouldCalculateTotalAssetPurchaseValueInSummary() {
        Asset a1 = new Asset();
        a1.setPurchasePrice(new BigDecimal("1200.00"));
        Asset a2 = new Asset();
        a2.setPurchasePrice(new BigDecimal("800.50"));
        Asset a3 = new Asset();
        a3.setPurchasePrice(null);

        when(assetRepository.findAll(any(Specification.class))).thenReturn(List.of(a1, a2, a3));
        when(dashboardService.getAssetStatistics()).thenReturn(
                new AssetStatisticsResponse(3L, List.of(), List.of(), List.of(), List.of()));
        when(dashboardService.getMaintenanceStatistics()).thenReturn(
                new MaintenanceStatisticsResponse(0L, BigDecimal.ZERO, List.of(), List.of(), List.of()));
        when(dashboardService.getLicenseStatistics()).thenReturn(
                new LicenseStatisticsResponse(0L, 0L, 0L, 0L, 0L));
        when(assetRepository.countWarrantiesExpiringBetween(any(), any())).thenReturn(1L);
        when(licenseRepository.countExpiringBetween(any(), any())).thenReturn(2L);

        var summary = reportService.getSummary(null, null, 30);

        assertThat(summary.totalAssetPurchaseValue()).isEqualByComparingTo("2000.50");
        assertThat(summary.upcomingWarrantyExpirations()).isEqualTo(1L);
        assertThat(summary.upcomingLicenseExpirations()).isEqualTo(2L);
    }

    @Test
    void shouldExportExpiringWarrantiesCsv() {
        AssetCategory category = new AssetCategory();
        category.setName("Laptops");

        Asset asset = new Asset();
        asset.setAssetTag("AF-LAP-010");
        asset.setName("ThinkPad T14");
        asset.setCategory(category);
        asset.setManufacturer("Lenovo");
        asset.setModel("T14 Gen 4");
        asset.setWarrantyExpirationDate(LocalDate.of(2026, 12, 20));
        asset.setStatus(AssetStatus.AVAILABLE);

        when(assetRepository.findWarrantiesExpiringBetween(any(), any())).thenReturn(List.of(asset));

        String csv = new String(reportService.exportReportCsv("EXPIRING_WARRANTIES", 30), StandardCharsets.UTF_8);

        assertThat(csv).contains("Asset Tag,Name,Category");
        assertThat(csv).contains("AF-LAP-010,ThinkPad T14,Laptops");
    }

    @Test
    void shouldExportDefaultBreakdownCsv() {
        when(dashboardService.getAssetStatistics()).thenReturn(new AssetStatisticsResponse(
                5L,
                List.of(new LabelCount("Laptops", 3L)),
                List.of(new LabelCount("AVAILABLE", 5L)),
                List.of(),
                List.of()
        ));

        String csv = new String(reportService.exportReportCsv("ASSET_BREAKDOWN", 30), StandardCharsets.UTF_8);

        assertThat(csv).contains("Dimension,Label,Count");
        assertThat(csv).contains("Category,Laptops,3");
        assertThat(csv).contains("Status,AVAILABLE,5");
    }
}
