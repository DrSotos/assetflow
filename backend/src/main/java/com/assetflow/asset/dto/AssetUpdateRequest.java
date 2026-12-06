package com.assetflow.asset.dto;

import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.common.validation.NullOrNotBlank;
import com.assetflow.common.validation.ValidationPatterns;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

public record AssetUpdateRequest(
        @NotBlank(message = "Asset tag is required")
        @Pattern(regexp = ValidationPatterns.ASSET_TAG_REGEX,
                message = "Asset tag must be 2-64 characters using letters, numbers, '.', '_' or '-'")
        String assetTag,

        @NotBlank(message = "Asset name is required")
        @Size(max = 150)
        String name,

        @NotNull(message = "Category ID is required")
        UUID categoryId,

        @NotBlank(message = "Manufacturer is required")
        @Size(max = 100)
        String manufacturer,

        @NotBlank(message = "Model is required")
        @Size(max = 120)
        String model,

        @NullOrNotBlank
        @Size(max = 120)
        String serialNumber,

        LocalDate purchaseDate,

        @DecimalMin(value = "0.00", message = "Purchase price cannot be negative")
        BigDecimal purchasePrice,

        LocalDate warrantyExpirationDate,

        @NullOrNotBlank
        @Size(max = 150)
        String supplier,

        @NotNull(message = "Condition is required")
        AssetCondition condition,

        UUID locationId,

        @Size(max = 5000)
        String notes
) {
}
