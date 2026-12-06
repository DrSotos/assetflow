package com.assetflow.report.controller;

import com.assetflow.report.service.ReportService;
import com.assetflow.report.service.ReportService.ReportSummaryResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/reports")
@PreAuthorize("hasAuthority('REPORT_READ')")
@RequiredArgsConstructor
@Tag(name = "Reports", description = "Operational analytics and CSV report exports")
public class ReportController {

    private final ReportService reportService;

    @GetMapping("/summary")
    @Operation(summary = "Get aggregated asset, maintenance, and license analytics summary")
    public ResponseEntity<ReportSummaryResponse> getSummary(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) UUID departmentId,
            @RequestParam(defaultValue = "30") int expirationDays
    ) {
        return ResponseEntity.ok(reportService.getSummary(category, departmentId, expirationDays));
    }

    @GetMapping("/export")
    @Operation(summary = "Export operational report as CSV")
    public ResponseEntity<byte[]> exportReport(
            @RequestParam(defaultValue = "ASSET_BREAKDOWN") String type,
            @RequestParam(defaultValue = "30") int expirationDays
    ) {
        byte[] csv = reportService.exportReportCsv(type, expirationDays);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=assetflow-report.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv);
    }
}
