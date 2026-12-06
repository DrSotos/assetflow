package com.assetflow.employee.dto;

import com.assetflow.employee.entity.EmploymentStatus;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public record EmployeeStatusUpdateRequest(
        @NotNull(message = "Employment status is required")
        EmploymentStatus status,

        LocalDate terminatedAt
) {
}
