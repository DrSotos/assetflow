package com.assetflow.report.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.asset.repository.AssetSpecifications;
import com.assetflow.dashboard.dto.DashboardDtos.AssetStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.LicenseStatisticsResponse;
import com.assetflow.dashboard.dto.DashboardDtos.MaintenanceStatisticsResponse;
import com.assetflow.dashboard.service.DashboardService;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import lombok.RequiredArgsConstructor;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ReportService {

    private final DashboardService dashboardService;
    private final AssetRepository assetRepository;
    private final SoftwareLicenseRepository licenseRepository;

    public record ReportSummaryResponse(
            AssetStatisticsResponse assets,
            MaintenanceStatisticsResponse maintenance,
            LicenseStatisticsResponse licenses,
            BigDecimal totalAssetPurchaseValue,
            long upcomingWarrantyExpirations,
            long upcomingLicenseExpirations
    ) {
    }

    @Transactional(readOnly = true)
    public ReportSummaryResponse getSummary(String categoryCode, UUID departmentId, int expirationDays) {
        LocalDate today = LocalDate.now();
        LocalDate horizon = today.plusDays(Math.max(1, expirationDays));

        List<Asset> filteredAssets = assetRepository.findAll(
                AssetSpecifications.withFilters(null, categoryCode, null, null, departmentId, null));

        BigDecimal purchaseTotal = filteredAssets.stream()
                .map(Asset::getPurchasePrice)
                .filter(java.util.Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        return new ReportSummaryResponse(
                dashboardService.getAssetStatistics(),
                dashboardService.getMaintenanceStatistics(),
                dashboardService.getLicenseStatistics(),
                purchaseTotal,
                assetRepository.countWarrantiesExpiringBetween(today, horizon),
                licenseRepository.countExpiringBetween(today, horizon)
        );
    }

    @Transactional(readOnly = true)
    public byte[] exportReportCsv(String reportType, int expirationDays) {
        LocalDate today = LocalDate.now();
        LocalDate horizon = today.plusDays(Math.max(1, expirationDays));

        try (ByteArrayOutputStream out = new ByteArrayOutputStream();
             OutputStreamWriter writer = new OutputStreamWriter(out, StandardCharsets.UTF_8)) {

            switch (reportType.toUpperCase()) {
                case "EXPIRING_WARRANTIES" -> {
                    try (CSVPrinter printer = new CSVPrinter(writer, CSVFormat.DEFAULT.builder()
                            .setHeader("Asset Tag", "Name", "Category", "Manufacturer", "Model",
                                    "Warranty Expiration", "Status")
                            .build())) {
                        for (Asset a : assetRepository.findWarrantiesExpiringBetween(today, horizon)) {
                            printer.printRecord(a.getAssetTag(), a.getName(), a.getCategory().getName(),
                                    a.getManufacturer(), a.getModel(), a.getWarrantyExpirationDate(), a.getStatus());
                        }
                    }
                }
                case "EXPIRING_LICENSES" -> {
                    try (CSVPrinter printer = new CSVPrinter(writer, CSVFormat.DEFAULT.builder()
                            .setHeader("Software Name", "Vendor", "Type", "Total Seats",
                                    "Allocated Seats", "Expiration Date", "Renewal Cost")
                            .build())) {
                        for (SoftwareLicense l : licenseRepository.findExpiringBetween(today, horizon)) {
                            printer.printRecord(l.getSoftwareName(), l.getSoftwareVendor(), l.getLicenseType(),
                                    l.getTotalPurchasedSeats(), l.getAllocatedSeats(),
                                    l.getExpirationDate(), l.getRenewalCost());
                        }
                    }
                }
                default -> {
                    AssetStatisticsResponse stats = dashboardService.getAssetStatistics();
                    try (CSVPrinter printer = new CSVPrinter(writer, CSVFormat.DEFAULT.builder()
                            .setHeader("Dimension", "Label", "Count")
                            .build())) {
                        for (var c : stats.byCategory()) {
                            printer.printRecord("Category", c.label(), c.count());
                        }
                        for (var s : stats.byStatus()) {
                            printer.printRecord("Status", s.label(), s.count());
                        }
                        for (var d : stats.byDepartment()) {
                            printer.printRecord("Department", d.label(), d.count());
                        }
                        for (var l : stats.byLocation()) {
                            printer.printRecord("Location", l.label(), l.count());
                        }
                    }
                }
            }

            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to export report CSV", ex);
        }
    }
}
