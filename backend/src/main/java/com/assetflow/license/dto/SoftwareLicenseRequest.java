package com.assetflow.license.dto;

import com.assetflow.common.validation.NullOrNotBlank;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.LicenseType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SoftwareLicenseRequest(
        @NotBlank(message = "Software name is required")
        @Size(max = 150)
        String softwareName,

        @NotBlank(message = "Software vendor is required")
        @Size(max = 150)
        String softwareVendor,

        @NullOrNotBlank
        @Size(max = 500)
        String licenseKey,

        @NotNull(message = "License type is required")
        LicenseType licenseType,

        @NotNull(message = "Total purchased seats is required")
        @Min(value = 1, message = "Total purchased seats must be at least 1")
        Integer totalPurchasedSeats,

        @NotNull(message = "Purchase date is required")
        LocalDate purchaseDate,

        LocalDate expirationDate,

        @DecimalMin(value = "0.00", message = "Renewal cost cannot be negative")
        BigDecimal renewalCost,

        LicenseStatus status,

        @Size(max = 5000)
        String notes
) {
}
