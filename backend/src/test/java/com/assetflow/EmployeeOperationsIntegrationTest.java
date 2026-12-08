package com.assetflow;

import com.assetflow.assignment.service.OverdueReturnScheduler;
import com.assetflow.config.BusinessDate;
import com.assetflow.employee.service.OffboardingScheduler;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.RoleRepository;
import com.assetflow.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.StreamSupport;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.http.HttpHeaders.AUTHORIZATION;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ActiveProfiles("test")
class EmployeeOperationsIntegrationTest {
    private static final LocalDate TODAY = LocalDate.of(2026, 10, 19);
    private static final String PASSWORD = "IntegrationOnly!2026";

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @TestConfiguration
    static class TestClockConfiguration {
        @Bean
        @Primary
        TestBusinessDate testBusinessDate() {
            return new TestBusinessDate();
        }
    }

    static class TestBusinessDate extends BusinessDate {
        volatile LocalDate date = TODAY;

        TestBusinessDate() {
            super("UTC");
        }

        @Override
        public LocalDate today() {
            return date;
        }
    }

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper json;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private UserRepository users;
    @Autowired private RoleRepository roles;
    @Autowired private PasswordEncoder passwords;
    @Autowired private TestBusinessDate clock;
    @Autowired private OffboardingScheduler departures;
    @Autowired private OverdueReturnScheduler overdueReturns;

    private Session superAdmin;
    private Session it;
    private String department;

    record Session(String id, String access, String refresh) {}

    @BeforeEach
    void prepare() throws Exception {
        clock.date = TODAY;
        superAdmin = session(RoleName.SUPER_ADMIN, null);
        it = session(RoleName.IT_ADMIN, null);
        String code = code();
        department = send(post("/departments"), superAdmin, 201, Map.of("code", code, "name", code)).path("id").asText();
    }

    @Test
    void planningSeparatesSharedInventoryForecastAndUnfulfilledDemand() throws Exception {
        String planner = "/resource-planning";
        String scoped = planner + "?departmentId=" + department;
        Session hr = session(RoleName.HR_MANAGER, null);
        Session tech = session(RoleName.IT_TECHNICIAN, null);
        String departing = employee();
        Session requester = session(RoleName.EMPLOYEE, employee());
        read(planner, tech, 403);
        read(planner, requester, 403);
        read(planner + "?from=2026-11-01&to=2026-10-01", it, 422);

        String laptop = asset();
        String inRepair = asset();
        String license = license();
        JsonNode availableBefore = read(planner, it, 200).path("resources").path("sharedAvailability");
        String equipment = assign(departing, laptop, TODAY.plusDays(2));
        String repairAssignment = assign(departing, inRepair, TODAY.plusDays(2));
        send(post("/maintenance"), it, 201, Map.of("assetId", inRepair, "issueTitle", "Repair fixture",
                "issueDescription", "Blocks release while repair is active", "priority", "MEDIUM"));
        String allocation = send(post("/licenses/" + license + "/assign"), it, 200,
                Map.of("employeeId", departing)).path("id").asText();
        send(post("/employees/" + departing + "/offboarding"), hr, 200, Map.of(
                "departureDate", TODAY.plusDays(4).toString(), "departureType", "DISMISSAL", "notes", "Private planning fixture"));
        send(post("/requests/resources"), requester, 201,
                Map.of("kind", "EQUIPMENT", "title", "Laptop demand", "description", "Fixture demand"));
        String software = send(post("/requests/resources"), requester, 201,
                Map.of("kind", "SOFTWARE", "title", "Software demand", "description", "Fixture demand")).path("id").asText();
        send(post("/requests/" + software + "/decision"), it, 200, Map.of("accepted", true, "reason", "Approved fixture"));

        JsonNode global = read(planner, it, 200).path("resources").path("sharedAvailability");
        assertThat(global.path("equipment").asLong()).isEqualTo(availableBefore.path("equipment").asLong() - 2);
        assertThat(global.path("softwareSeats").asLong()).isEqualTo(availableBefore.path("softwareSeats").asLong() - 1);
        JsonNode itPlan = read(scoped, it, 200);
        assertThat(itPlan.has("scheduledDepartures")).isFalse();
        assertThat(itPlan.toString()).doesNotContain("DISMISSAL", "Private planning fixture");
        JsonNode resources = itPlan.path("resources");
        assertThat(resources.has("sharedAvailability")).isFalse();
        assertThat(ids(resources.path("expectedReleases"))).containsExactly(equipment, allocation);
        assertThat(resources.path("expectedReleases").get(0).path("date").asText()).isEqualTo(TODAY.plusDays(2).toString());
        assertThat(resources.path("demand").path("pendingEquipment").asInt()).isEqualTo(1);
        assertThat(resources.path("demand").path("approvedSoftware").asInt()).isEqualTo(1);
        var singleDay = read(scoped + "&from=" + TODAY.plusDays(2) + "&to=" + TODAY.plusDays(2), it, 200);
        assertThat(ids(singleDay.path("resources").path("expectedReleases"))).containsExactly(equipment);
        JsonNode otherScope = read(planner + "?departmentId=" + UUID.randomUUID(), it, 200);
        assertThat(otherScope.path("resources").path("expectedReleases").isEmpty()).isTrue();
        assertThat(otherScope.path("resources").path("demand").path("approvedSoftware").asInt()).isZero();
        JsonNode hrPlan = read(scoped, hr, 200);
        assertThat(hrPlan.has("resources")).isFalse();
        assertThat(hrPlan.path("workforce").path("current").asInt()).isEqualTo(2);
        assertThat(hrPlan.path("scheduledDepartures").get(0).path("employeeId").asText()).isEqualTo(departing);
        assertThat(hrPlan.toString()).doesNotContain("DISMISSAL", "Private planning fixture");

        send(post("/assignments/" + equipment + "/return"), it, 200, Map.of("returnCondition", "GOOD"));
        send(post("/assignments/" + repairAssignment + "/return"), it, 200, Map.of("returnCondition", "GOOD"));
        send(post("/licenses/" + license + "/revoke"), it, 200, Map.of("employeeId", departing));
        var returned = read(planner, it, 200).path("resources").path("sharedAvailability");
        assertThat(returned.path("equipment").asLong()).isEqualTo(global.path("equipment").asLong() + 1);
        assertThat(returned.path("softwareSeats").asLong()).isEqualTo(global.path("softwareSeats").asLong() + 1);
        assertThat(read(scoped, it, 200).path("resources").path("expectedReleases").isEmpty()).isTrue();
        send(post("/requests/" + software + "/fulfill"), it, 200, Map.of("resourceId", license));
        assertThat(read(scoped, it, 200).path("resources").path("demand").path("approvedSoftware").asInt()).isZero();
    }

    @Test
    void workforceCountsUseTheSameDefinitionsAsPaginatedLists() throws Exception {
        Session hr = session(RoleName.HR_MANAGER, null);
        JsonNode baseline = read("/dashboard/overview", hr, 200);
        employee();
        employee();
        employee();
        String onLeave = employee();
        send(patch("/employees/" + onLeave + "/status"), hr, 200, Map.of("status", "ON_LEAVE"));
        for (int i = 0; i < 3; i++) {
            send(post("/employees/" + employee() + "/offboarding"), hr, 200,
                    Map.of("departureDate", TODAY.toString(), "departureType", "RESIGNATION"));
        }

        JsonNode dashboard = read("/dashboard/overview", hr, 200);
        for (Object[] check : new Object[][]{
                {"currentWorkforce", "CURRENT", 4}, {"activeEmployees", "ACTIVE", 3},
                {"employeesOnLeave", "ON_LEAVE", 1}, {"inactiveEmployees", "INACTIVE", 3},
                {"totalEmployees", "ALL", 7}}) {
            String metric = (String) check[0];
            long total = (int) check[2];
            String path = "/employees?size=1&workforce=" + check[1];
            assertThat(read(path + "&departmentId=" + department, hr, 200).path("totalElements").asLong())
                    .isEqualTo(total);
            assertThat(dashboard.path(metric).asLong()).isEqualTo(baseline.path(metric).asLong() + total);
            assertThat(read(path, hr, 200).path("totalElements").asLong()).isEqualTo(dashboard.path(metric).asLong());
        }

        send(patch("/employees/" + onLeave + "/status"), hr, 200, Map.of("status", "ACTIVE"));
        JsonNode returned = read("/dashboard/overview", hr, 200);
        assertThat(returned.path("activeEmployees").asLong()).isEqualTo(dashboard.path("activeEmployees").asLong() + 1);
        assertThat(returned.path("employeesOnLeave").asLong()).isEqualTo(baseline.path("employeesOnLeave").asLong());
        assertThat(returned.path("currentWorkforce").asLong()).isEqualTo(dashboard.path("currentWorkforce").asLong());
    }

    @Test
    void scheduledDepartureSeparatesCutoffFromObligationsAndSupportsCancellation() throws Exception {
        String employee = employee();
        Session employeeSession = session(RoleName.EMPLOYEE, employee);
        Session hr = session(RoleName.HR_MANAGER, null);
        Session technician = session(RoleName.IT_TECHNICIAN, null);
        String profile = "/employees/" + employee;
        String flow = profile + "/offboarding";
        String assigned = asset();
        String assignment = assign(employee, assigned, null);
        String license = license();
        send(post("/licenses/" + license + "/assign"), it, 200, Map.of("employeeId", employee));

        var future = Map.of("departureDate", TODAY.plusDays(2).toString(), "departureType", "DISMISSAL",
                "notes", "Private synthetic HR note");
        long openBefore = read("/dashboard/overview", hr, 200).path("openOffboardings").asLong();
        read(flow, hr, 200);
        send(post(flow), it, 403, future);
        send(post(flow), technician, 403, future);
        send(post(flow), employeeSession, 403, future);
        send(post("/assignments"), hr, 403, Map.of("assetId", assigned, "employeeId", employee));
        send(post("/licenses/" + license + "/revoke"), hr, 403, Map.of("employeeId", employee));
        send(post("/licenses/" + license + "/assign"), hr, 403, Map.of("employeeId", employee));
        read("/audit-logs", hr, 403);
        read("/audit-logs", it, 403);
        read("/audit-logs", superAdmin, 200);
        read("/users", it, 403);
        read("/users", hr, 403);
        read("/roles", superAdmin, 200);
        JsonNode profileBefore = read(profile, hr, 200);
        var edit = Map.of("employeeCode", profileBefore.path("employeeCode").asText(),
                "firstName", "Workflow", "lastName", profileBefore.path("lastName").asText(),
                "workEmail", profileBefore.path("workEmail").asText(), "departmentId", department,
                "jobTitle", "Updated QA role", "hireDate", "2025-01-15");
        send(put(profile), technician, 403, edit);
        send(put(profile), employeeSession, 403, edit);
        JsonNode edited = send(put(profile), hr, 200, edit);
        assertThat(edited.path("jobTitle").asText()).isEqualTo("Updated QA role");
        send(patch(profile + "/status"), hr, 200, Map.of("status", "ON_LEAVE"));
        send(patch(profile + "/status"), it, 403, Map.of("status", "ACTIVE"));
        send(patch(profile + "/status"), hr, 200, Map.of("status", "ACTIVE"));
        send(patch(profile + "/status"), hr, 422, Map.of("status", "INACTIVE"));

        JsonNode schedule = send(post(flow), hr, 200, future);
        assertThat(schedule.path("status").asText()).isEqualTo("SCHEDULED");
        assertThat(read("/dashboard/overview", hr, 200).path("openOffboardings").asLong()).isEqualTo(openBefore + 1);
        assertThat(schedule.path("departureType").asText()).isEqualTo("DISMISSAL");
        assertThat(read(flow, hr, 200).path("notes").asText()).isEqualTo("Private synthetic HR note");
        JsonNode operational = read(flow, it, 200);
        assertThat(operational.has("notes")).isFalse();
        assertThat(operational.has("departureType")).isFalse();
        read(flow, technician, 403);
        String cancelPath = flow + "/" + schedule.path("id").asText() + "/cancel";
        assertThat(schedule.path("account").path("enabled").asBoolean()).isTrue();
        assertThat(schedule.path("equipment").get(0).path("id").asText()).isEqualTo(assignment);
        assertThat(schedule.path("licenses").size()).isEqualTo(1);
        send(post(cancelPath), it, 403, null);
        assertThat(send(post(cancelPath), hr, 200, null).hasNonNull("cancelledAt")).isTrue();
        assertThat(read("/dashboard/overview", hr, 200).path("openOffboardings").asLong()).isEqualTo(openBefore);
        assertThat(read(flow, hr, 200).path("status").asText()).isEqualTo("CANCELLED");
        assertThat(read("/offboarding/history?employeeId=" + employee, hr, 200).path("content").get(0)
                .path("status").asText()).isEqualTo("CANCELLED");
        read("/auth/me", employeeSession, 200);

        String scheduled = send(post(flow), hr, 200, future).path("id").asText();
        departures.processDueDepartures();
        read("/auth/me", employeeSession, 200);
        assertThat(ids(read("/offboarding", it, 200))).contains(scheduled);
        String currentList = "/employees?workforce=CURRENT&departmentId=" + department;
        assertThat(ids(read(currentList, hr, 200).path("content"))).contains(employee);

        clock.date = TODAY.plusDays(2);
        assertThat(ids(read(currentList, hr, 200).path("content"))).doesNotContain(employee);
        var due = read("/employees?workforce=INACTIVE&departmentId=" + department, hr, 200).path("content").get(0);
        assertThat(due.path("terminatedAt").asText()).isEqualTo(clock.today().toString());
        assertThat(ids(read("/offboarding", it, 200))).contains(scheduled);
        departures.processDueDepartures();
        departures.processDueDepartures();
        read("/auth/me", employeeSession, 401);
        assertThat(ids(read("/employees?assignable=true", it, 200).path("content"))).doesNotContain(employee);
        send(post(flow + "/" + scheduled + "/cancel"), hr, 409, null);
        String departedUsername = users.findById(uuid(employeeSession.id())).orElseThrow().getUsername();
        send(post("/auth/login"), null, 401, Map.of("usernameOrEmail", departedUsername, "password", PASSWORD));
        assertThat(read(flow, it, 200).path("status").asText()).isEqualTo("IN_PROGRESS");
        send(post("/auth/refresh"), null, 401, Map.of("refreshToken", employeeSession.refresh()));
        assertThat(jdbc.queryForObject("SELECT enabled FROM users WHERE id = ?", Boolean.class, uuid(employeeSession.id()))).isFalse();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM refresh_tokens WHERE user_id = ? AND revoked = false",
                Long.class, uuid(employeeSession.id()))).isZero();
        JsonNode inactive = read(profile, hr, 200);
        assertThat(inactive.path("employmentStatus").asText()).isEqualTo("INACTIVE");
        assertThat(inactive.path("terminatedAt").asText()).isEqualTo(clock.today().toString());
        send(patch(profile + "/status"), hr, 422, Map.of("status", "ACTIVE"));
        assertThat(read("/assets/" + assigned, it, 200).path("status").asText()).isEqualTo("ASSIGNED");
        assertThat(read(flow, hr, 200).hasNonNull("completedAt")).isFalse();
        assertThat(read("/licenses/" + license, it, 200).path("availableSeats").asInt()).isZero();

        send(post("/assignments"), it, 422, Map.of("assetId", asset(), "employeeId", employee));
        String otherLicense = license();
        send(post("/licenses/" + otherLicense + "/assign"), it, 422, Map.of("employeeId", employee));
        assertThat(ids(read("/employees?assignable=true", it, 200).path("content"))).doesNotContain(employee);
        assertThat(ids(read("/licenses/" + otherLicense + "/eligible-employees", it, 200).path("content"))).doesNotContain(employee);

        send(post("/assignments/" + assignment + "/return"), it, 200, Map.of("returnCondition", "GOOD"));
        assertThat(read(flow, hr, 200).hasNonNull("completedAt")).isFalse();
        send(post("/licenses/" + license + "/revoke"), it, 200, Map.of("employeeId", employee));
        send(post("/licenses/" + license + "/revoke"), it, 404, Map.of("employeeId", employee));
        assertThat(read("/licenses/" + license, it, 200).path("availableSeats").asInt()).isEqualTo(1);
        departures.processDueDepartures();
        assertThat(read(flow, hr, 200).hasNonNull("completedAt")).isTrue();
        assertThat(ids(read("/offboarding", it, 200))).doesNotContain(scheduled);
        JsonNode history = read("/offboarding/history?employeeId=" + employee, it, 200).path("content");
        assertThat(ids(history)).containsExactly(scheduled, schedule.path("id").asText());
        assertThat(history.get(0).path("status").asText()).isEqualTo("COMPLETED");
        assertThat(history.toString()).doesNotContain("DISMISSAL", "Private synthetic HR note");
        JsonNode audit = read("/audit-logs?actionType=OFFBOARDING_STARTED", superAdmin, 200).path("content");
        assertThat(audit.toString()).contains(employee).doesNotContain("DISMISSAL", "Private synthetic HR note");
        assertThat(auditCount(employee, "OFFBOARDING_ACCESS_CUTOFF")).isEqualTo(1);
        assertThat(auditCount(employee, "OFFBOARDING_COMPLETED")).isEqualTo(1);
        assertThat(auditCount(employee, "OFFBOARDING_CANCELLED")).isEqualTo(1);
        assertThat(auditCount(employee, "OFFBOARDING_CHECKLIST_UPDATED")).isEqualTo(2);
    }

    @Test
    void pastAndSameDayDeparturesWithoutAnAccountApplyImmediately() throws Exception {
        for (LocalDate date : new LocalDate[]{TODAY.minusDays(1), TODAY}) {
            String employee = employee();
            JsonNode departure = send(post("/employees/" + employee + "/offboarding"),
                    superAdmin, 200, Map.of("departureDate", date.toString()));
            assertThat(departure.hasNonNull("account")).isFalse();
            assertThat(departure.hasNonNull("cutoffAt")).isTrue();
            assertThat(departure.hasNonNull("completedAt")).isTrue();
            assertThat(departure.path("status").asText()).isEqualTo("COMPLETED");
            assertThat(ids(read("/offboarding", it, 200))).doesNotContain(departure.path("id").asText());
            JsonNode history = read("/offboarding/history?employeeId=" + employee, superAdmin, 200).path("content");
            assertThat(history.get(0).path("status").asText()).isEqualTo("COMPLETED");
            assertThat(history.get(0).has("departureType")).isFalse();
            assertThat(read("/employees/" + employee, it, 200).path("terminatedAt").asText()).isEqualTo(date.toString());
        }
    }

    @Test
    void futureDepartureWithoutObligationsAppearsInBothActiveAndOpenLists() throws Exception {
        String employee = employee();
        String path = "/employees/" + employee + "/offboarding";
        Session hr = session(RoleName.HR_MANAGER, null);
        Session tech = session(RoleName.IT_TECHNICIAN, null);
        send(post(path), hr, 422, Map.of("departureDate", "2024-01-01", "departureType", "OTHER"));
        assertThat(read(path, hr, 200).has("id")).isFalse();
        JsonNode saved = send(post(path), hr, 200, Map.of("departureDate", TODAY.plusDays(2).toString(),
                "departureType", "END_OF_CONTRACT", "notes", "Synthetic private details"));
        assertThat(saved.path("status").asText()).isEqualTo("SCHEDULED");
        assertThat(saved.path("equipment").isEmpty()).isTrue();
        assertThat(saved.path("licenses").isEmpty()).isTrue();
        assertThat(ids(read("/offboarding", it, 200))).contains(saved.path("id").asText());
        assertThat(read(path, hr, 200).path("status").asText()).isEqualTo("SCHEDULED");
        JsonNode metrics = read("/dashboard/overview", hr, 200);
        for (String[] count : new String[][]{
                {"totalEmployees", "/employees"}, {"activeEmployees", "/employees?status=ACTIVE"},
                {"openOffboardings", "/employees?openOffboarding=true"}}) {
            JsonNode list = read(count[1], hr, 200);
            assertThat(metrics.path(count[0]).asLong()).isEqualTo(list.path("totalElements").asLong());
        }
        assertThat(ids(read("/employees?status=ACTIVE&openOffboarding=true", hr, 200).path("content")))
                .contains(employee);
        assertThat(read("/dashboard/overview", tech, 200).has("openOffboardings")).isFalse();
        read("/employees?openOffboarding=true", tech, 403);
        read("/offboarding/history", tech, 403);
        departures.processDueDepartures();
        assertThat(read(path, hr, 200).path("status").asText()).isEqualTo("SCHEDULED");
    }

    @Test
    void sameDayDepartureKeepsEquipmentOpenUntilTransferred() throws Exception {
        String employee = employee();
        String recipient = employee();
        String assignment = assign(employee, asset(), null);
        String path = "/employees/" + employee + "/offboarding";
        JsonNode saved = send(post(path), superAdmin, 200, Map.of("departureDate", TODAY.toString(),
                "departureType", "RESIGNATION"));
        assertThat(saved.path("status").asText()).isEqualTo("IN_PROGRESS");
        assertThat(ids(read("/offboarding", it, 200))).contains(saved.path("id").asText());
        assertThat(read(path, it, 200).path("equipment").size()).isEqualTo(1);
        send(post("/assignments/" + assignment + "/transfer"), it, 200, Map.of("targetEmployeeId", recipient));
        assertThat(read(path, it, 200).path("status").asText()).isEqualTo("COMPLETED");
        assertThat(ids(read("/offboarding", it, 200))).doesNotContain(saved.path("id").asText());
        assertThat(ids(read("/offboarding/history?employeeId=" + employee, it, 200).path("content")))
                .containsExactly(saved.path("id").asText());
    }

    @Test
    void linkedEmployeePickerExcludesOtherAccountsAndDuplicateLinksStillConflict() throws Exception {
        String linked = employee();
        String available = employee();
        Session existing = session(RoleName.EMPLOYEE, linked);
        assertThat(ids(read("/users/linkable-employees?size=200", superAdmin, 200).path("content")))
                .contains(available).doesNotContain(linked);
        assertThat(ids(read("/users/linkable-employees?size=200&userId=" + existing.id(), superAdmin, 200).path("content")))
                .contains(linked, available);
        read("/users/linkable-employees", it, 403);

        String username = code().toLowerCase(Locale.ROOT);
        var create = new HashMap<String, Object>(Map.of("username", username, "email", username + "@example.test",
                "password", PASSWORD, "employeeId", linked, "roles", List.of("EMPLOYEE"), "enabled", true));
        assertThat(send(post("/users"), superAdmin, 409, create).path("message").asText()).contains("already linked");
        create.put("employeeId", available);
        assertThat(send(post("/users"), superAdmin, 201, create).path("employeeId").asText()).isEqualTo(available);
        String userPath = "/users/" + existing.id();
        var update = new HashMap<String, Object>(Map.of("email", read(userPath, superAdmin, 200).path("email").asText(),
                "roles", List.of("EMPLOYEE"), "enabled", true, "locked", false, "employeeId", linked));
        assertThat(send(put(userPath), superAdmin, 200, update).path("employeeId").asText()).isEqualTo(linked);
        update.put("employeeId", available);
        assertThat(send(put(userPath), superAdmin, 409, update).path("message").asText()).contains("already linked");
    }

    @Test
    void reportsRespectOwnershipAndOpenOneMaintenanceTicketWithScopedProgress() throws Exception {
        String employee = employee();
        String otherEmployee = employee();
        Session reporter = session(RoleName.EMPLOYEE, employee);
        Session other = session(RoleName.EMPLOYEE, otherEmployee);
        Session tech = session(RoleName.IT_TECHNICIAN, null);
        Session otherTech = session(RoleName.IT_TECHNICIAN, null);
        String asset = asset();
        assign(employee, asset, null);
        var report = Map.of("assetId", asset, "title", "Battery problem", "description", "Battery stops charging.");
        send(post("/requests/problems"), other, 404, report);
        JsonNode submitted = send(post("/requests/problems"), reporter, 201, report);
        String id = submitted.path("id").asText();
        String request = "/requests/" + id;
        assertThat(submitted.path("status").asText()).isEqualTo("PENDING");
        assertThat(submitted.hasNonNull("maintenanceId")).isFalse();
        assertThat(read("/assets/" + asset, it, 200).path("status").asText()).isEqualTo("ASSIGNED");
        read(request, other, 404);
        assertThat(ids(read("/requests", other, 200).path("content"))).doesNotContain(id);
        read("/employees/" + otherEmployee, reporter, 403);
        send(post(request + "/decision"), reporter, 403, Map.of("accepted", true));
        send(post(request + "/decision"), tech, 403, Map.of("accepted", true));
        assertThat(postTwice(request + "/decision", it, Map.of("accepted", true))).containsExactlyInAnyOrder(200, 409);
        JsonNode accepted = read(request, reporter, 200);
        assertThat(accepted.path("status").asText()).isEqualTo("ACCEPTED");
        assertThat(read("/assets/" + asset + "/maintenance", it, 200).path("totalElements").asInt()).isEqualTo(1);
        assertThat(read("/assets/" + asset, it, 200).path("status").asText()).isEqualTo("IN_REPAIR");
        String maintenanceId = accepted.path("maintenanceId").asText();
        String ticket = "/maintenance/" + maintenanceId;
        read(ticket, reporter, 403);
        read(ticket, tech, 403);
        assertThat(ids(read("/maintenance/technicians", it, 200).path("content"))).contains(tech.id());
        var edit = Map.of("issueTitle", "Battery problem", "issueDescription", "Battery stops charging.",
                "priority", "MEDIUM", "assignedTechnicianId", tech.id());
        send(put(ticket), it, 200, edit);
        send(put(ticket), tech, 403, edit);
        assertThat(ids(read("/maintenance", tech, 200).path("content"))).contains(maintenanceId);
        assertThat(ids(read("/maintenance?technicianId=" + tech.id(), otherTech, 200).path("content"))).doesNotContain(maintenanceId);
        assertThat(ids(read("/assets/" + asset + "/maintenance", otherTech, 200).path("content"))).doesNotContain(maintenanceId);
        assertThat(ids(read("/dashboard/overview", otherTech, 200).path("recentMaintenanceActivities"))).doesNotContain(maintenanceId);

        send(patch(ticket + "/status"), otherTech, 403, Map.of("status", "IN_PROGRESS"));
        send(patch(ticket + "/status"), tech, 200, Map.of("status", "IN_PROGRESS"));
        assertThat(read(request, reporter, 200).path("maintenanceStatus").asText()).isEqualTo("IN_PROGRESS");
        send(post(ticket + "/complete"), otherTech, 403, Map.of("postRepairCondition", "GOOD"));
        send(post(ticket + "/complete"), tech, 200, Map.of("postRepairCondition", "GOOD"));
        assertThat(read(request, reporter, 200).path("maintenanceStatus").asText()).isEqualTo("COMPLETED");
        String rejected = send(post("/requests/problems"), reporter, 201, report).path("id").asText();
        send(post("/requests/" + rejected + "/decision"), it, 200, Map.of("accepted", false, "reason", "Duplicate report"));
        assertThat(read("/requests/" + rejected, reporter, 200).path("status").asText()).isEqualTo("REJECTED");
        assertThat(read("/assets/" + asset + "/maintenance", it, 200).path("totalElements").asInt()).isEqualTo(1);

        String techAsset = asset();
        send(post("/maintenance"), tech, 403, Map.of("assetId", techAsset, "issueTitle", "Technician report",
                "issueDescription", "Existing reporting flow", "priority", "MEDIUM", "assignedTechnicianId", otherTech.id()));
        JsonNode technicianReport = send(post("/maintenance"), tech, 201, Map.of("assetId", techAsset,
                "issueTitle", "Technician report", "issueDescription", "Existing reporting flow",
                "priority", "MEDIUM", "assignedTechnicianId", tech.id()));
        read("/maintenance/" + technicianReport.path("id").asText(), tech, 200);
    }

    @Test
    void equipmentAndSoftwareApprovalsRequireSeparateAvailableFulfillment() throws Exception {
        String recipient = employee();
        Session owner = session(RoleName.EMPLOYEE, recipient);
        String equipment = send(post("/requests/resources"), owner, 201,
                Map.of("kind", "EQUIPMENT", "title", "Travel laptop", "description", "Needed on site.")).path("id").asText();
        String request = "/requests/" + equipment;
        String asset = asset();
        var fulfillment = Map.of("resourceId", asset);
        send(post(request + "/fulfill"), it, 409, fulfillment);
        send(post(request + "/decision"), it, 422, Map.of("accepted", true));
        assertThat(send(post(request + "/decision"), it, 200, Map.of("accepted", true, "reason", "Inventory confirmed"))
                .path("status").asText()).isEqualTo("APPROVED");
        assertThat(read("/assets/" + asset, it, 200).path("status").asText()).isEqualTo("AVAILABLE");
        String temporaryAssignment = assign(employee(), asset, null);
        send(post(request + "/fulfill"), it, 422, fulfillment);
        assertThat(read(request, owner, 200).path("status").asText()).isEqualTo("APPROVED");
        send(post("/assignments/" + temporaryAssignment + "/return"), it, 200, Map.of("returnCondition", "GOOD"));
        assertThat(send(post(request + "/fulfill"), it, 200, fulfillment).path("status").asText()).isEqualTo("FULFILLED");
        send(post(request + "/fulfill"), it, 409, fulfillment);
        assertThat(read("/assets/" + asset + "/assignments", it, 200).path("totalElements").asInt()).isEqualTo(2);

        String software = send(post("/requests/resources"), owner, 201,
                Map.of("kind", "SOFTWARE", "title", "Editor license", "description", "Needed for work.")).path("id").asText();
        String license = license();
        String softwareRequest = "/requests/" + software;
        send(post(softwareRequest + "/decision"), it, 200, Map.of("accepted", true, "reason", "Approved for work"));
        assertThat(read("/licenses/" + license, it, 200).path("availableSeats").asInt()).isEqualTo(1);
        assertThat(postTwice(softwareRequest + "/fulfill", it, Map.of("resourceId", license)))
                .containsExactlyInAnyOrder(200, 409);
        assertThat(read(softwareRequest, owner, 200).path("status").asText()).isEqualTo("FULFILLED");
        assertThat(read("/licenses/" + license, it, 200).path("allocatedSeats").asInt()).isEqualTo(1);

        String rejected = send(post("/requests/resources"), owner, 201,
                Map.of("kind", "SOFTWARE", "title", "Extra license", "description", "Additional request.")).path("id").asText();
        send(post("/requests/" + rejected + "/decision"), it, 200, Map.of("accepted", false, "reason", "Existing allocation"));
        assertThat(read("/requests/" + rejected, owner, 200).path("decisionReason").asText()).isEqualTo("Existing allocation");
    }

    @Test
    void overdueReturnsUseBusinessDateDeduplicateRemindersAndTrackExtensions() throws Exception {
        String employee = employee();
        Session owner = session(RoleName.EMPLOYEE, employee);
        String late = assign(employee, asset(), TODAY.minusDays(1));
        String dueToday = assign(employee, asset(), TODAY);
        String noDue = assign(employee, asset(), null);
        long baseline = read("/dashboard/overview", it, 200).path("overdueAssignments").asLong();
        assertThat(ids(read("/assignments/overdue", it, 200).path("content")))
                .contains(late).doesNotContain(dueToday, noDue);

        overdueReturns.remindOverdueReturns();
        overdueReturns.remindOverdueReturns();
        assertThat(reminders(late, owner.id())).isEqualTo(1);
        assertThat(reminders(late, it.id())).isEqualTo(1);
        assertThat(reminders(dueToday, owner.id())).isZero();

        LocalDate extended = TODAY.plusDays(4);
        var extension = Map.of("expectedReturnDate", extended.toString(), "reason", "Extend for field assignment");
        send(post("/assignments/" + late + "/extend"), owner, 403, extension);
        send(post("/assignments/" + late + "/extend"), it, 200, extension);
        assertThat(ids(read("/assignments/overdue", it, 200).path("content"))).doesNotContain(late);
        assertThat(read("/dashboard/overview", it, 200).path("overdueAssignments").asLong()).isEqualTo(baseline - 1);
        assertThat(jdbc.queryForObject("""
                SELECT count(*) FROM audit_logs WHERE entity_id = ? AND action_type = 'ASSIGNMENT_RETURN_DATE_EXTENDED'
                AND actor_user_id = ? AND old_values ->> 'expectedReturnDate' = ?
                AND new_values ->> 'expectedReturnDate' = ? AND new_values ->> 'reason' = ?
                """, Long.class, uuid(late), uuid(it.id()), TODAY.minusDays(1).toString(), extended.toString(),
                "Extend for field assignment")).isEqualTo(1);

        clock.date = extended.plusDays(1);
        overdueReturns.remindOverdueReturns();
        overdueReturns.remindOverdueReturns();
        assertThat(reminders(late, owner.id())).isEqualTo(2);
        send(post("/assignments/" + late + "/return"), it, 200, Map.of("returnCondition", "GOOD"));
        assertThat(ids(read("/assignments/overdue", it, 200).path("content"))).doesNotContain(late).contains(dueToday);
        overdueReturns.remindOverdueReturns();
        assertThat(reminders(late, owner.id())).isEqualTo(2);
    }

    private long reminders(String assignment, String userId) {
        return jdbc.queryForObject("SELECT count(*) FROM notifications WHERE related_entity_id = ? AND recipient_user_id = ? AND type = 'ASSIGNMENT_OVERDUE'",
                Long.class, uuid(assignment), uuid(userId));
    }

    private long auditCount(String entity, String action) {
        return jdbc.queryForObject("SELECT count(*) FROM audit_logs WHERE entity_id = ? AND action_type = ?",
                Long.class, uuid(entity), action);
    }

    private String assign(String employee, String asset, LocalDate due) throws Exception {
        var payload = new HashMap<>(Map.of("employeeId", employee, "assetId", asset,
                "assignmentDate", TODAY.minusDays(5).toString()));
        if (due != null) payload.put("expectedReturnDate", due.toString());
        return send(post("/assignments"), it, 201, payload).path("id").asText();
    }

    private String employee() throws Exception {
        String code = code();
        return send(post("/employees"), superAdmin, 201, Map.of("employeeCode", code, "firstName", "Workflow",
                "lastName", code, "workEmail", code + "@example.test", "jobTitle", "QA",
                "departmentId", department, "hireDate", "2025-01-15")).path("id").asText();
    }

    private String asset() throws Exception {
        String category = jdbc.queryForObject("SELECT id FROM asset_categories WHERE code = 'LAPTOP'", UUID.class).toString();
        return send(post("/assets"), it, 201, Map.of("assetTag", code(), "name", "Test Laptop",
                "categoryId", category, "manufacturer", "Fixture", "model", "QA", "condition", "GOOD")).path("id").asText();
    }

    private String license() throws Exception {
        return send(post("/licenses"), it, 201, Map.of("softwareName", code(), "softwareVendor", "Fixture",
                "licenseType", "SUBSCRIPTION", "totalPurchasedSeats", 1, "purchaseDate", "2025-01-15")).path("id").asText();
    }

    private Session session(RoleName role, String employee) throws Exception {
        String username = code().toLowerCase(Locale.ROOT);
        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@example.test");
        user.setPasswordHash(passwords.encode(PASSWORD));
        user.setRoles(Set.of(roles.findByName(role).orElseThrow()));
        if (employee != null) user.setEmployeeId(uuid(employee));
        users.save(user);
        JsonNode tokens = send(post("/auth/login"), null, 200, Map.of("usernameOrEmail", username, "password", PASSWORD));
        return new Session(user.getId().toString(), tokens.path("accessToken").asText(), tokens.path("refreshToken").asText());
    }

    private JsonNode read(String path, Session session, int expected) throws Exception {
        return send(get(path), session, expected, null);
    }

    private MockHttpServletRequestBuilder get(String path) {
        return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/api/v1" + path);
    }

    private MockHttpServletRequestBuilder post(String path) {
        return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1" + path);
    }

    private MockHttpServletRequestBuilder patch(String path) {
        return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/v1" + path);
    }

    private MockHttpServletRequestBuilder put(String path) {
        return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/v1" + path);
    }

    private List<Integer> postTwice(String path, Session session, Map<String, ?> body) throws Exception {
        Callable<Integer> operation = () -> mvc.perform(configure(post(path), session, body))
                .andReturn().getResponse().getStatus();
        try (var executor = Executors.newFixedThreadPool(2)) {
            var results = executor.invokeAll(List.of(operation, operation));
            return List.of(results.get(0).get(), results.get(1).get());
        }
    }

    private JsonNode send(MockHttpServletRequestBuilder request, Session session, int expected, Map<String, ?> body) throws Exception {
        String content = mvc.perform(configure(request, session, body)).andExpect(status().is(expected))
                .andReturn().getResponse().getContentAsString();
        return json.readTree(content);
    }

    private MockHttpServletRequestBuilder configure(MockHttpServletRequestBuilder request, Session session,
            Map<String, ?> body) throws Exception {
        if (session != null) request.header(AUTHORIZATION, "Bearer " + session.access());
        if (body != null) request.contentType(APPLICATION_JSON).content(json.writeValueAsString(body));
        // Authentication fixtures use separate IPs so the production rate limit stays enabled.
        request.with(req -> {
            req.setRemoteAddr("qa-" + code().toLowerCase(Locale.ROOT));
            return req;
        });
        return request;
    }

    private List<String> ids(JsonNode rows) {
        return StreamSupport.stream(rows.spliterator(), false).map(row -> row.path("id").asText()).toList();
    }

    private String code() {
        return "QA-" + UUID.randomUUID().toString().substring(0, 8);
    }

    private UUID uuid(String id) {
        return UUID.fromString(id);
    }
}
