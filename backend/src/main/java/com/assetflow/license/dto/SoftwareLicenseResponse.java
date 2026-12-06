package com.assetflow.license.dto;

import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.LicenseType;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record SoftwareLicenseResponse(
        UUID id,
        String softwareName,
        String softwareVendor,
        String maskedLicenseKey,
        String licenseKey,
        LicenseType licenseType,
        Integer totalPurchasedSeats,
        Integer allocatedSeats,
        Integer availableSeats,
        LocalDate purchaseDate,
        LocalDate expirationDate,
        boolean expiringSoon,
        boolean lowSeats,
        BigDecimal renewalCost,
        LicenseStatus status,
        String notes,
        Instant createdAt,
        Instant updatedAt
) {
}
