package com.assetflow.license.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record LicenseAllocateRequest(
        @NotNull(message = "Employee ID is required")
        UUID employeeId,

        @Size(max = 1000)
        String notes
) {
}
