package com.assetflow.employee.service;

import com.assetflow.employee.entity.WorkforceView;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.employee.repository.EmployeeSpecifications;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class WorkforceService {
    private final EmployeeRepository employees;

    public record Counts(long current, long active, long onLeave, long inactive, long all, Long openOffboardings) {}

    public Counts counts(UUID department, LocalDate today, UserPrincipal actor) {
        if (!actor.hasPermission("EMPLOYEE_READ")) return null;
        var scope = EmployeeSpecifications.withFilters(null, department, null);
        long active = employees.count(scope.and(EmployeeSpecifications.workforce(WorkforceView.ACTIVE, today)));
        long onLeave = employees.count(scope.and(EmployeeSpecifications.workforce(WorkforceView.ON_LEAVE, today)));
        long inactive = employees.count(scope.and(EmployeeSpecifications.workforce(WorkforceView.INACTIVE, today)));
        long current = active + onLeave;
        Long open = actor.hasPermission("OFFBOARDING_MANAGE") || actor.hasPermission("OFFBOARDING_QUEUE")
                ? employees.count(scope.and(EmployeeSpecifications.openOffboarding())) : null;
        return new Counts(current, active, onLeave, inactive, current + inactive, open);
    }
}
