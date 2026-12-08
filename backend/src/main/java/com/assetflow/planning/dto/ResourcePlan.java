package com.assetflow.planning.dto;

import com.assetflow.employee.service.WorkforceService.Counts;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public record ResourcePlan(
        LocalDate asOf, LocalDate from, LocalDate to, Counts workforce,
        List<ScheduledDeparture> scheduledDepartures, Resources resources
) {
    public record ScheduledDeparture(UUID id, UUID employeeId, String employeeName, LocalDate date) {}
    public record Resources(SharedAvailability sharedAvailability, List<ExpectedRelease> expectedReleases, Demand demand) {}
    public record SharedAvailability(long equipment, long softwareSeats) {}
    public record ExpectedRelease(UUID id, ResourceType type, String label, LocalDate date, ReleaseSource source) {}
    public record Demand(long pendingEquipment, long approvedEquipment, long pendingSoftware, long approvedSoftware) {}
    public enum ResourceType { EQUIPMENT, SOFTWARE }
    public enum ReleaseSource { EXPECTED_RETURN, SCHEDULED_DEPARTURE }
}
