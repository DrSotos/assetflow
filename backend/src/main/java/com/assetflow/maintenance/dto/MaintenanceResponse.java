package com.assetflow.maintenance.dto;

import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.maintenance.entity.MaintenancePriority;
import com.assetflow.maintenance.entity.MaintenanceStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record MaintenanceResponse(
        UUID id,
        UUID assetId,
        String assetTag,
        String assetName,
        String issueTitle,
        String issueDescription,
        UUID reportedByUserId,
        String reportedByUsername,
        UUID assignedTechnicianId,
        String assignedTechnicianUsername,
        LocalDate reportedDate,
        LocalDate startDate,
        LocalDate completionDate,
        MaintenanceStatus status,
        MaintenancePriority priority,
        BigDecimal repairCost,
        String repairProvider,
        String resolutionNotes,
        AssetCondition postRepairCondition,
        Instant createdAt,
        Instant updatedAt
) {
}
