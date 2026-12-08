package com.assetflow.planning.service;

import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.config.BusinessDate;
import com.assetflow.employee.entity.Offboarding;
import com.assetflow.employee.repository.OffboardingRepository;
import com.assetflow.employee.service.WorkforceService;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ForbiddenException;
import com.assetflow.license.entity.LicenseAssignmentStatus;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.repository.LicenseAssignmentRepository;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.license.repository.SoftwareLicenseSpecifications;
import com.assetflow.planning.dto.ResourcePlan;
import com.assetflow.planning.dto.ResourcePlan.Demand;
import com.assetflow.planning.dto.ResourcePlan.ExpectedRelease;
import com.assetflow.planning.dto.ResourcePlan.ReleaseSource;
import com.assetflow.planning.dto.ResourcePlan.ResourceType;
import com.assetflow.planning.dto.ResourcePlan.Resources;
import com.assetflow.planning.dto.ResourcePlan.ScheduledDeparture;
import com.assetflow.planning.dto.ResourcePlan.SharedAvailability;
import com.assetflow.request.entity.ItRequest;
import com.assetflow.request.repository.ItRequestRepository;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ResourcePlanningService {
    private final BusinessDate businessDate;
    private final WorkforceService workforce;
    private final OffboardingRepository offboardings;
    private final AssetRepository assets;
    private final AssetAssignmentRepository assignments;
    private final SoftwareLicenseRepository licenses;
    private final LicenseAssignmentRepository allocations;
    private final ItRequestRepository requests;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public ResourcePlan plan(UUID department, LocalDate from, LocalDate to, UserPrincipal actor) {
        if (department != null && !actor.hasPermission("DEPARTMENT_READ")) {
            throw new ForbiddenException("Department access is required");
        }
        LocalDate today = businessDate.today();
        var window = new Window(from == null ? today : from, to);
        boolean canReviewDepartures = actor.hasPermission("OFFBOARDING_MANAGE");
        boolean canPlanResources = actor.hasPermission("OFFBOARDING_QUEUE") && actor.hasPermission("ASSET_READ")
                && actor.hasPermission("ASSIGNMENT_READ") && actor.hasPermission("LICENSE_READ")
                && actor.hasPermission("REQUEST_TRIAGE");
        var departures = canReviewDepartures || canPlanResources
                ? offboardings.findOpenInRange(department, window.start(), window.end()) : List.<Offboarding>of();
        var scheduled = canReviewDepartures ? departures.stream()
                .filter(row -> row.getDepartureDate().isAfter(today))
                .map(row -> new ScheduledDeparture(row.getId(), row.getEmployee().getId(), row.getEmployee().getFullName(),
                        row.getDepartureDate())).toList() : null;
        var resources = canPlanResources ? resources(department, window, departures) : null;
        return new ResourcePlan(today, window.start(), window.end(), workforce.counts(department, today, actor), scheduled, resources);
    }

    private Resources resources(UUID department, Window window, List<Offboarding> departures) {
        var dates = departures.stream().collect(Collectors.toMap(row -> row.getEmployee().getId(), Offboarding::getDepartureDate));
        var releases = new ArrayList<ExpectedRelease>();
        for (var assignment : assignments.findPlanningReturns(department, window.start(), window.end())) {
            LocalDate due = assignment.getExpectedReturnDate();
            LocalDate departure = dates.get(assignment.getEmployee().getId());
            boolean useReturn = window.includes(due) && (departure == null || !due.isAfter(departure));
            LocalDate date = useReturn ? due : departure;
            if (date != null) {
                var asset = assignment.getAsset();
                releases.add(new ExpectedRelease(assignment.getId(), ResourceType.EQUIPMENT,
                        asset.getAssetTag() + " · " + asset.getName(), date,
                        useReturn ? ReleaseSource.EXPECTED_RETURN : ReleaseSource.SCHEDULED_DEPARTURE));
            }
        }
        addSeatReleases(releases, dates);
        releases.sort(Comparator.comparing(ExpectedRelease::date).thenComparing(ExpectedRelease::label).thenComparing(ExpectedRelease::id));

        SharedAvailability shared = department == null
                ? new SharedAvailability(assets.countByStatus(AssetStatus.AVAILABLE), availableSeats()) : null;
        var demand = requests.countPlanningDemand(department);
        return new Resources(shared, releases, new Demand(
                count(demand, ItRequest.Kind.EQUIPMENT, ItRequest.Status.PENDING),
                count(demand, ItRequest.Kind.EQUIPMENT, ItRequest.Status.APPROVED),
                count(demand, ItRequest.Kind.SOFTWARE, ItRequest.Status.PENDING),
                count(demand, ItRequest.Kind.SOFTWARE, ItRequest.Status.APPROVED)));
    }

    private void addSeatReleases(List<ExpectedRelease> releases, Map<UUID, LocalDate> dates) {
        if (dates.isEmpty()) return;
        for (var allocation : allocations.findByEmployeeIdInAndStatus(dates.keySet(), LicenseAssignmentStatus.ACTIVE)) {
            var date = dates.get(allocation.getEmployee().getId());
            var license = allocation.getLicense();
            if (license.getStatus() == LicenseStatus.ACTIVE
                    && (license.getExpirationDate() == null || !license.getExpirationDate().isBefore(date))) {
                releases.add(new ExpectedRelease(allocation.getId(), ResourceType.SOFTWARE, license.getSoftwareName(),
                        date, ReleaseSource.SCHEDULED_DEPARTURE));
            }
        }
    }

    private long availableSeats() {
        // The allocation workflow uses the server calendar to check the license validity date.
        return licenses.findAll(SoftwareLicenseSpecifications.withAvailableSeats(LocalDate.now())).stream()
                .mapToLong(SoftwareLicense::getAvailableSeats).sum();
    }

    private static long count(List<ItRequestRepository.DemandCount> rows, ItRequest.Kind kind, ItRequest.Status status) {
        return rows.stream().filter(row -> row.getKind() == kind && row.getStatus() == status)
                .mapToLong(ItRequestRepository.DemandCount::getTotal).sum();
    }

    private record Window(LocalDate start, LocalDate end) {
        private Window {
            if (end == null) end = start.plusDays(30);
            long days = ChronoUnit.DAYS.between(start, end);
            if (days < 0 || days > 365) {
                throw new BusinessRuleException("Choose a planning range of 366 days or fewer, with the end on or after the start");
            }
        }

        boolean includes(LocalDate date) { return date != null && !date.isBefore(start) && !date.isAfter(end); }
    }
}
