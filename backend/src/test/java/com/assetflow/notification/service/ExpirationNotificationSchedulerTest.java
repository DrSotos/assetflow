package com.assetflow.notification.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.config.AppProperties;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.user.entity.RoleName;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ExpirationNotificationSchedulerTest {

    @Mock
    private AssetRepository assetRepository;
    @Mock
    private SoftwareLicenseRepository softwareLicenseRepository;
    @Mock
    private NotificationService notificationService;

    private ExpirationNotificationScheduler scheduler;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(
                null, null, new AppProperties.NotificationProperties(30, 30, 2));
        scheduler = new ExpirationNotificationScheduler(
                assetRepository, softwareLicenseRepository, notificationService, props);
    }

    @Test
    void shouldDispatchDeduplicatedNotificationsForExpiringWarrantiesAndLicenses() {
        LocalDate expiryDate = LocalDate.now().plusDays(10);

        Asset asset = new Asset();
        asset.setId(UUID.randomUUID());
        asset.setAssetTag("AF-LAP-009");
        asset.setName("ThinkPad X1");
        asset.setWarrantyExpirationDate(expiryDate);

        SoftwareLicense license = new SoftwareLicense();
        license.setId(UUID.randomUUID());
        license.setSoftwareName("JetBrains");
        license.setSoftwareVendor("JetBrains");
        license.setExpirationDate(expiryDate);

        when(assetRepository.findWarrantiesExpiringBetween(any(), any())).thenReturn(List.of(asset));
        when(softwareLicenseRepository.findExpiringBetween(any(), any())).thenReturn(List.of(license));

        scheduler.checkUpcomingExpirations();

        verify(notificationService).notifyRoles(
                eq(Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN)),
                eq(NotificationType.WARRANTY_EXPIRING),
                any(),
                any(),
                eq("ASSET"),
                eq(asset.getId()),
                eq("WARRANTY_EXPIRING:" + asset.getId() + ":" + expiryDate)
        );
        verify(notificationService).notifyRoles(
                eq(Set.of(RoleName.SUPER_ADMIN, RoleName.IT_ADMIN)),
                eq(NotificationType.LICENSE_EXPIRING),
                any(),
                any(),
                eq("SOFTWARE_LICENSE"),
                eq(license.getId()),
                eq("LICENSE_EXPIRING:" + license.getId() + ":" + expiryDate)
        );
    }
}
