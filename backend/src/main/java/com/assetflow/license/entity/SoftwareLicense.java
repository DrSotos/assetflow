package com.assetflow.license.entity;

import com.assetflow.common.entity.BaseAuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Getter
@Setter
@NoArgsConstructor
@Entity
@Table(name = "software_licenses")
public class SoftwareLicense extends BaseAuditableEntity {

    @Column(name = "software_name", nullable = false, length = 150)
    private String softwareName;

    @Column(name = "software_vendor", nullable = false, length = 150)
    private String softwareVendor;

    @Column(name = "encrypted_license_key")
    private String encryptedLicenseKey;

    @Column(name = "license_key_last4", length = 8)
    private String licenseKeyLast4;

    @Enumerated(EnumType.STRING)
    @Column(name = "license_type", nullable = false, length = 30)
    private LicenseType licenseType;

    @Column(name = "total_purchased_seats", nullable = false)
    private Integer totalPurchasedSeats;

    @Column(name = "allocated_seats", nullable = false)
    private Integer allocatedSeats = 0;

    @Column(name = "purchase_date", nullable = false)
    private LocalDate purchaseDate;

    @Column(name = "expiration_date")
    private LocalDate expirationDate;

    @Column(name = "renewal_cost", precision = 12, scale = 2)
    private BigDecimal renewalCost;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    private LicenseStatus status = LicenseStatus.ACTIVE;

    @Column(name = "notes")
    private String notes;

    public int getAvailableSeats() {
        return totalPurchasedSeats - allocatedSeats;
    }
}
