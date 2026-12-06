package com.assetflow.asset.mapper;

import com.assetflow.asset.dto.AssetCategoryResponse;
import com.assetflow.asset.dto.AssetResponse;
import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCategory;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.config.AppProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Component
@RequiredArgsConstructor
public class AssetMapper {

    private final AppProperties appProperties;

    public AssetCategoryResponse toCategoryResponse(AssetCategory category) {
        return new AssetCategoryResponse(
                category.getId(),
                category.getCode(),
                category.getName(),
                category.getDescription()
        );
    }

    public AssetResponse toResponse(Asset asset) {
        LocalDate today = LocalDate.now();
        LocalDate warrantyDate = asset.getWarrantyExpirationDate();
        int warningDays = appProperties.notifications().warrantyWarningDays();

        boolean warrantyExpired = warrantyDate != null && warrantyDate.isBefore(today);
        boolean warrantyExpiringSoon = warrantyDate != null
                && !warrantyExpired
                && !warrantyDate.isAfter(today.plusDays(warningDays))
                && asset.getStatus() != AssetStatus.RETIRED
                && asset.getStatus() != AssetStatus.LOST;

        return new AssetResponse(
                asset.getId(),
                asset.getAssetTag(),
                asset.getName(),
                asset.getCategory().getId(),
                asset.getCategory().getCode(),
                asset.getCategory().getName(),
                asset.getManufacturer(),
                asset.getModel(),
                asset.getSerialNumber(),
                asset.getPurchaseDate(),
                asset.getPurchasePrice(),
                warrantyDate,
                warrantyExpired,
                warrantyExpiringSoon,
                asset.getSupplier(),
                asset.getCondition(),
                asset.getStatus(),
                asset.getLocation() != null ? asset.getLocation().getId() : null,
                asset.getLocation() != null ? asset.getLocation().getName() : null,
                asset.getCurrentEmployee() != null ? asset.getCurrentEmployee().getId() : null,
                asset.getCurrentEmployee() != null ? asset.getCurrentEmployee().getFullName() : null,
                asset.getCurrentEmployee() != null && asset.getCurrentEmployee().getDepartment() != null
                        ? asset.getCurrentEmployee().getDepartment().getName()
                        : null,
                asset.getNotes(),
                asset.getRetiredAt(),
                asset.getCreatedAt(),
                asset.getUpdatedAt()
        );
    }
}
