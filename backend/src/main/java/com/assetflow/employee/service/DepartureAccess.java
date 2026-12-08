package com.assetflow.employee.service;

import com.assetflow.config.BusinessDate;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.security.UserPrincipal;

import java.util.Map;
import com.assetflow.employee.repository.OffboardingRepository;
import com.assetflow.exception.BusinessRuleException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
@RequiredArgsConstructor
public class DepartureAccess {
    private final OffboardingRepository offboardings;
    private final BusinessDate businessDate;
    private final AuditLogService audit;

    public void recordChecklistAction(UUID employeeId, UUID obligationId, String action, UserPrincipal actor, String ip) {
        offboardings.findByEmployeeIdAndCancelledAtIsNull(employeeId)
                .filter(o -> o.getCompletedAt() == null)
                .ifPresent(o -> audit.record(actor.getId(), actor.getUsername(), "OFFBOARDING_CHECKLIST_UPDATED",
                        "EMPLOYEE", employeeId, "Resolved offboarding obligation", null,
                        Map.of("offboardingId", o.getId().toString(), "obligationId", obligationId.toString(),
                                "action", action), ip));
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
