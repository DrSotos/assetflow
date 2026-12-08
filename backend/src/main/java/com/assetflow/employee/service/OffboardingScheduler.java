package com.assetflow.employee.service;

import com.assetflow.config.BusinessDate;
import com.assetflow.employee.repository.OffboardingRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class OffboardingScheduler {
    private final OffboardingRepository offboardings;
    private final OffboardingService service;
    private final BusinessDate businessDate;

    @Scheduled(fixedDelay = 30_000)
    public void processDueDepartures() {
        for (var employeeId : offboardings.findDueEmployeeIds(businessDate.today())) {
            process(employeeId);
        }
    }

    @TransactionalEventListener
    public void checklistChanged(DepartureAccess.ChecklistChanged event) {
        process(event.employeeId());
    }

    private void process(UUID employeeId) {
        try {
            service.process(employeeId);
        } catch (RuntimeException ex) {
            log.error("Could not process offboarding for employee {}", employeeId, ex);
        }
    }
}
