package com.assetflow.employee.service;

import com.assetflow.config.BusinessDate;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.security.UserPrincipal;

import java.util.Map;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.entity.Offboarding;
import com.assetflow.employee.repository.OffboardingRepository;
import com.assetflow.exception.BusinessRuleException;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class DepartureAccess {
    private final OffboardingRepository offboardings;
    private final BusinessDate businessDate;
    private final AuditLogService audit;
    private final ApplicationEventPublisher events;

    public record ChecklistChanged(UUID employeeId) {}

    public Specification<Employee> eligibleEmployees() {
        var today = businessDate.today();
        return (employee, query, cb) -> {
            var departure = query.subquery(UUID.class);
            var row = departure.from(Offboarding.class);
            departure.select(row.get("id")).where(
                    cb.equal(row.get("employee").get("id"), employee.get("id")),
                    cb.isNull(row.get("cancelledAt")),
                    cb.lessThanOrEqualTo(row.get("departureDate"), today));
            return cb.and(cb.equal(employee.get("employmentStatus"), EmploymentStatus.ACTIVE),
                    cb.not(cb.exists(departure)));
        };
    }

    public void recordChecklistAction(UUID employeeId, UUID obligationId, String action, UserPrincipal actor, String ip) {
        offboardings.findByEmployeeIdAndCancelledAtIsNull(employeeId)
                .filter(o -> o.getCompletedAt() == null)
                .ifPresent(o -> {
                    audit.record(actor.getId(), actor.getUsername(), "OFFBOARDING_CHECKLIST_UPDATED",
                            "EMPLOYEE", employeeId, "Resolved offboarding obligation", null,
                            Map.of("offboardingId", o.getId().toString(), "obligationId", obligationId.toString(),
                                    "action", action), ip);
                    events.publishEvent(new ChecklistChanged(employeeId));
                });
    }

    public boolean isDue(UUID employeeId) {
        return employeeId != null && offboardings
                .existsByEmployeeIdAndCancelledAtIsNullAndDepartureDateLessThanEqual(employeeId, businessDate.today());
    }

    public void requireEligible(UUID employeeId) {
        if (isDue(employeeId)) {
            throw new BusinessRuleException("The employee has reached their offboarding departure date");
        }
    }
}
