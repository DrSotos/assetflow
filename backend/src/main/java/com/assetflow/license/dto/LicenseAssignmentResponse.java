package com.assetflow.license.dto;

import com.assetflow.license.entity.LicenseAssignmentStatus;

import java.time.Instant;
import java.util.UUID;

public record LicenseAssignmentResponse(
        UUID id,
        UUID licenseId,
        String softwareName,
        String softwareVendor,
        UUID employeeId,
        String employeeCode,
        String employeeName,
        String departmentName,
        UUID assignedByUserId,
        String assignedByUsername,
        UUID revokedByUserId,
        String revokedByUsername,
        Instant assignedAt,
        Instant revokedAt,
        LicenseAssignmentStatus status,
        String notes
) {
}
