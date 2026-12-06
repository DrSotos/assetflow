package com.assetflow.maintenance.dto;

import com.assetflow.asset.entity.AssetCondition;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record CompleteMaintenanceRequest(
        LocalDate completionDate,

        @DecimalMin(value = "0.00", message = "Repair cost cannot be negative")
        BigDecimal repairCost,

        @NotNull(message = "Post-repair condition is required")
        AssetCondition postRepairCondition,

        @Size(max = 5000)
        String resolutionNotes
) {
}
