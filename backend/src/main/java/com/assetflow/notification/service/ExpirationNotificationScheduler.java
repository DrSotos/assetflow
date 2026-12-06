package com.assetflow.notification.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.config.AppProperties;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.user.entity.RoleName;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/**
 * Daily scheduled job generating deduplicated notifications for upcoming warranty
 * and software license expirations.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ExpirationNotificationScheduler {

    private static final Set<RoleName> ADMIN_ROLES = Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN);

    private final AssetRepository assetRepository;
    private final SoftwareLicenseRepository softwareLicenseRepository;
    private final NotificationService notificationService;
    private final AppProperties appProperties;

    @Scheduled(cron = "0 0 8 * * *")
    @Transactional
    public void checkUpcomingExpirations() {
        LocalDate today = LocalDate.now();
        checkWarranties(today);
        checkLicenses(today);
    }

    private void checkWarranties(LocalDate today) {
        int days = appProperties.notifications().warrantyWarningDays();
        LocalDate horizon = today.plusDays(days);
        List<Asset> expiring = assetRepository.findWarrantiesExpiringBetween(today, horizon);

        for (Asset asset : expiring) {
            String dedupKey = "WARRANTY_EXPIRING:" + asset.getId() + ":" + asset.getWarrantyExpirationDate();
            notificationService.notifyRoles(
                    ADMIN_ROLES,
                    NotificationType.WARRANTY_EXPIRING,
                    "Asset Warranty Expiring Soon",
                    String.format("Asset %s (%s) warranty expires on %s",
                            asset.getAssetTag(), asset.getName(), asset.getWarrantyExpirationDate()),
                    "ASSET",
                    asset.getId(),
                    dedupKey
            );
        }
    }

    private void checkLicenses(LocalDate today) {
        int days = appProperties.notifications().licenseWarningDays();
        LocalDate horizon = today.plusDays(days);
        List<SoftwareLicense> expiring = softwareLicenseRepository.findExpiringBetween(today, horizon);

        for (SoftwareLicense license : expiring) {
            String dedupKey = "LICENSE_EXPIRING:" + license.getId() + ":" + license.getExpirationDate();
            notificationService.notifyRoles(
                    ADMIN_ROLES,
                    NotificationType.LICENSE_EXPIRING,
                    "Software License Expiring Soon",
                    String.format("%s (%s) license expires on %s",
                            license.getSoftwareName(), license.getSoftwareVendor(), license.getExpirationDate()),
                    "SOFTWARE_LICENSE",
                    license.getId(),
                    dedupKey
            );
        }
    }
}
