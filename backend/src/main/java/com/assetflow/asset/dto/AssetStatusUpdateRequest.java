package com.assetflow.asset.dto;

import com.assetflow.asset.entity.AssetStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record AssetStatusUpdateRequest(
        @NotNull(message = "Target status is required")
        AssetStatus status,

        @Size(max = 1000)
        String reason
) {
}
