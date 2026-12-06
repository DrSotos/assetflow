package com.assetflow.asset.repository;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import jakarta.persistence.criteria.JoinType;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

public final class AssetSpecifications {

    private AssetSpecifications() {
    }

    public static Specification<Asset> withFilters(
            String search,
            String categoryCode,
            AssetStatus status,
            AssetCondition condition,
            UUID departmentId,
            UUID locationId
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), pattern),
                        cb.like(cb.lower(root.get("assetTag")), pattern),
                        cb.like(cb.lower(cb.coalesce(root.get("serialNumber"), "")), pattern),
                        cb.like(cb.lower(root.get("model")), pattern),
                        cb.like(cb.lower(root.get("manufacturer")), pattern)
                ));
            }
            if (categoryCode != null && !categoryCode.isBlank()) {
                predicates.add(cb.equal(
                        cb.upper(root.get("category").get("code")),
                        categoryCode.trim().toUpperCase(Locale.ROOT)
                ));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (condition != null) {
                predicates.add(cb.equal(root.get("condition"), condition));
            }
            if (departmentId != null) {
                var empJoin = root.join("currentEmployee", JoinType.INNER);
                predicates.add(cb.equal(empJoin.get("department").get("id"), departmentId));
            }
            if (locationId != null) {
                predicates.add(cb.equal(root.get("location").get("id"), locationId));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
