package com.assetflow.maintenance.dto;

import com.assetflow.maintenance.entity.MaintenanceStatus;
import jakarta.validation.constraints.NotNull;

public record MaintenanceStatusUpdateRequest(
        @NotNull(message = "Maintenance status is required")
        MaintenanceStatus status
) {
}
