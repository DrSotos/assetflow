package com.assetflow.asset.dto;

import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record AssetResponse(
        UUID id,
        String assetTag,
        String name,
        UUID categoryId,
        String categoryCode,
        String categoryName,
        String manufacturer,
        String model,
        String serialNumber,
        LocalDate purchaseDate,
        BigDecimal purchasePrice,
        LocalDate warrantyExpirationDate,
        boolean warrantyExpired,
        boolean warrantyExpiringSoon,
        String supplier,
        AssetCondition condition,
        AssetStatus status,
        UUID locationId,
        String locationName,
        UUID currentEmployeeId,
        String currentEmployeeName,
        String currentEmployeeDepartment,
        String notes,
        Instant retiredAt,
        Instant createdAt,
        Instant updatedAt
) {
}
