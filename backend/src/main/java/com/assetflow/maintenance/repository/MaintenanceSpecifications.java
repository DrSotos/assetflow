package com.assetflow.maintenance.repository;

import com.assetflow.maintenance.entity.MaintenancePriority;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public final class MaintenanceSpecifications {

    private MaintenanceSpecifications() {
    }

    public static Specification<MaintenanceRecord> withFilters(
            MaintenanceStatus status,
            MaintenancePriority priority,
            UUID assetId,
            UUID technicianId
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            if (priority != null) {
                predicates.add(cb.equal(root.get("priority"), priority));
            }
            if (assetId != null) {
                predicates.add(cb.equal(root.get("asset").get("id"), assetId));
            }
            if (technicianId != null) {
                predicates.add(cb.equal(root.get("assignedTechnician").get("id"), technicianId));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
