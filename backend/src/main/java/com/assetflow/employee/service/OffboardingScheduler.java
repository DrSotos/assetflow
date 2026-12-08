package com.assetflow.employee.service;

import com.assetflow.config.BusinessDate;
import com.assetflow.employee.repository.OffboardingRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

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
            try {
                service.process(employeeId);
            } catch (RuntimeException ex) {
                log.error("Could not process offboarding for employee {}", employeeId, ex);
            }
        }
    }
}
