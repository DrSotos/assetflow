package com.assetflow.employee.repository;

import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.entity.Offboarding;
import com.assetflow.employee.entity.WorkforceView;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

public final class EmployeeSpecifications {

    private EmployeeSpecifications() {
    }

    public static Specification<Employee> openOffboarding() {
        return (employee, query, cb) -> {
            var matches = query.subquery(UUID.class);
            var departure = matches.from(Offboarding.class);
            matches.select(departure.get("id")).where(
                    cb.equal(departure.get("employee").get("id"), employee.get("id")),
                    cb.isNull(departure.get("cancelledAt")),
                    cb.isNull(departure.get("completedAt")));
            return cb.exists(matches);
        };
    }

    public static Specification<Employee> workforce(WorkforceView view, LocalDate today) {
        if (view == WorkforceView.ALL) return (employee, query, cb) -> cb.conjunction();
        return (employee, query, cb) -> {
            var matches = query.subquery(UUID.class);
            var departure = matches.from(Offboarding.class);
            matches.select(departure.get("id")).where(
                    cb.equal(departure.get("employee").get("id"), employee.get("id")),
                    cb.isNull(departure.get("cancelledAt")),
                    cb.lessThanOrEqualTo(departure.get("departureDate"), today));
            var due = cb.exists(matches);
            var employment = employee.get("employmentStatus");
            return switch (view) {
                case CURRENT -> cb.and(employment.in(EmploymentStatus.ACTIVE, EmploymentStatus.ON_LEAVE), cb.not(due));
                case ACTIVE -> cb.and(cb.equal(employment, EmploymentStatus.ACTIVE), cb.not(due));
                case ON_LEAVE -> cb.and(cb.equal(employment, EmploymentStatus.ON_LEAVE), cb.not(due));
                case INACTIVE -> cb.or(cb.equal(employment, EmploymentStatus.INACTIVE), due);
                case ALL -> cb.conjunction();
            };
        };
    }

    public static Specification<Employee> withFilters(
            String search,
            UUID departmentId,
            EmploymentStatus status
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (search != null && !search.isBlank()) {
                String pattern = "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("employeeCode")), pattern),
                        cb.like(cb.lower(root.get("firstName")), pattern),
                        cb.like(cb.lower(root.get("lastName")), pattern),
                        cb.like(cb.lower(root.get("workEmail")), pattern),
                        cb.like(cb.lower(root.get("jobTitle")), pattern)
                ));
            }
            if (departmentId != null) {
                predicates.add(cb.equal(root.get("department").get("id"), departmentId));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("employmentStatus"), status));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
