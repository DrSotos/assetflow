package com.assetflow.asset.dto;

import java.util.UUID;

public record AssetCategoryResponse(
        UUID id,
        String code,
        String name,
        String description
) {
}
