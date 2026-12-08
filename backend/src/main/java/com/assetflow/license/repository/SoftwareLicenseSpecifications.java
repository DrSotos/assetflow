package com.assetflow.license.repository;

import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.LicenseType;
import com.assetflow.license.entity.SoftwareLicense;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public final class SoftwareLicenseSpecifications {

    private SoftwareLicenseSpecifications() {
    }

    public static Specification<SoftwareLicense> withAvailableSeats(LocalDate today) {
        return (root, query, cb) -> cb.and(
                cb.equal(root.get("status"), LicenseStatus.ACTIVE),
                cb.lt(root.get("allocatedSeats"), root.get("totalPurchasedSeats")),
                cb.or(cb.isNull(root.get("expirationDate")),
                        cb.greaterThanOrEqualTo(root.get("expirationDate"), today)));
    }

    public static Specification<SoftwareLicense> withFilters(
            String search,
            LicenseStatus status,
            LicenseType licenseType
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("softwareName")), pattern),
                        cb.like(cb.lower(root.get("softwareVendor")), pattern)
                ));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (licenseType != null) {
                predicates.add(cb.equal(root.get("licenseType"), licenseType));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
