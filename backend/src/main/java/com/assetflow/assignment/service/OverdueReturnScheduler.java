package com.assetflow.assignment.service;

import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.config.BusinessDate;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Slf4j
@Component
@RequiredArgsConstructor
public class OverdueReturnScheduler {
    private final AssetAssignmentRepository assignments;
    private final AssignmentService assignmentService;
    private final BusinessDate businessDate;

    @Scheduled(fixedDelay = 60_000)
    public void remindOverdueReturns() {
        for (var assignmentId : assignments.findOverdueWithoutReminder(businessDate.today())) {
            try {
                assignmentService.remindIfOverdue(assignmentId);
            } catch (RuntimeException ex) {
                log.error("Could not send overdue reminder for assignment {}", assignmentId, ex);
            }
        }
    }
}
