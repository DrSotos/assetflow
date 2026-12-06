package com.assetflow.license.mapper;

import com.assetflow.common.crypto.AesGcmEncryptionService;
import com.assetflow.config.AppProperties;
import com.assetflow.license.dto.LicenseAssignmentResponse;
import com.assetflow.license.dto.SoftwareLicenseResponse;
import com.assetflow.license.entity.LicenseAssignment;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.SoftwareLicense;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Component
@RequiredArgsConstructor
public class LicenseMapper {

    private final AesGcmEncryptionService encryptionService;
    private final AppProperties appProperties;

    public SoftwareLicenseResponse toResponse(SoftwareLicense license, boolean includeDecryptedKey) {
        LocalDate today = LocalDate.now();
        int warningDays = appProperties.notifications().licenseWarningDays();
        int lowSeatThreshold = appProperties.notifications().lowSeatThreshold();

        boolean expiringSoon = license.getStatus() == LicenseStatus.ACTIVE
                && license.getExpirationDate() != null
                && !license.getExpirationDate().isBefore(today)
                && !license.getExpirationDate().isAfter(today.plusDays(warningDays));

        int availableSeats = license.getAvailableSeats();
        boolean lowSeats = license.getStatus() == LicenseStatus.ACTIVE && availableSeats <= lowSeatThreshold;

        String masked = license.getLicenseKeyLast4() != null
                ? "****-****-" + license.getLicenseKeyLast4()
                : null;
        String rawKey = (includeDecryptedKey && license.getEncryptedLicenseKey() != null)
                ? encryptionService.decrypt(license.getEncryptedLicenseKey())
                : null;

        return new SoftwareLicenseResponse(
                license.getId(),
                license.getSoftwareName(),
                license.getSoftwareVendor(),
                masked,
                rawKey,
                license.getLicenseType(),
                license.getTotalPurchasedSeats(),
                license.getAllocatedSeats(),
                availableSeats,
                license.getPurchaseDate(),
                license.getExpirationDate(),
                expiringSoon,
                lowSeats,
                license.getRenewalCost(),
                license.getStatus(),
                license.getNotes(),
                license.getCreatedAt(),
                license.getUpdatedAt()
        );
    }

    public LicenseAssignmentResponse toAssignmentResponse(LicenseAssignment la) {
        return new LicenseAssignmentResponse(
                la.getId(),
                la.getLicense().getId(),
                la.getLicense().getSoftwareName(),
                la.getLicense().getSoftwareVendor(),
                la.getEmployee().getId(),
                la.getEmployee().getEmployeeCode(),
                la.getEmployee().getFullName(),
                la.getEmployee().getDepartment().getName(),
                la.getAssignedByUser().getId(),
                la.getAssignedByUser().getUsername(),
                la.getRevokedByUser() != null ? la.getRevokedByUser().getId() : null,
                la.getRevokedByUser() != null ? la.getRevokedByUser().getUsername() : null,
                la.getAssignedAt(),
                la.getRevokedAt(),
                la.getStatus(),
                la.getNotes()
        );
    }
}
