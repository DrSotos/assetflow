package com.assetflow.maintenance.dto;

import com.assetflow.common.validation.NullOrNotBlank;
import com.assetflow.maintenance.entity.MaintenancePriority;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record MaintenanceUpdateRequest(
        @NotBlank(message = "Issue title is required")
        @Size(max = 200)
        String issueTitle,

        @NotBlank(message = "Issue description is required")
        @Size(max = 5000)
        String issueDescription,

        @NotNull(message = "Priority is required")
        MaintenancePriority priority,

        UUID assignedTechnicianId,

        LocalDate startDate,

        @NullOrNotBlank
        @Size(max = 150)
        String repairProvider,

        @DecimalMin(value = "0.00", message = "Repair cost cannot be negative")
        BigDecimal repairCost,

        @Size(max = 5000)
        String resolutionNotes
) {
}
