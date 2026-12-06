package com.assetflow.license.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record LicenseRevokeRequest(
        @NotNull(message = "Employee ID is required")
        UUID employeeId
) {
}
