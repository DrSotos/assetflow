package com.assetflow.assignment;

import com.assetflow.assignment.dto.CreateAssignmentRequest;
import com.assetflow.assignment.dto.TransferAssignmentRequest;
import com.assetflow.assignment.service.AssignmentService;
import com.assetflow.employee.dto.EmployeeStatusUpdateRequest;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.service.EmployeeService;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.User;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

@SpringBootTest
@ActiveProfiles("test")
@Testcontainers
class AssignmentDeactivationIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired private JdbcTemplate jdbc;
    @Autowired private TransactionTemplate transactions;
    @Autowired private AssignmentService assignments;
    @Autowired private EmployeeService employees;

    @ParameterizedTest(name = "{0}, employee deactivation commits first: {1}")
    @CsvSource({"ASSIGN, true", "ASSIGN, false", "TRANSFER, true", "TRANSFER, false"})
    void shouldSerializeEquipmentGrantAndEmployeeDeactivation(String operation, boolean deactivateFirst) {
        String suffix = UUID.randomUUID().toString().substring(0, 8);
        UUID department = jdbc.queryForObject("""
                INSERT INTO departments (code, name) VALUES (?, ?) RETURNING id
                """, UUID.class, "RACE-" + suffix, "Race Test " + suffix);
        UUID recipient = createEmployee(department, "TARGET-" + suffix);
        UUID asset = jdbc.queryForObject("""
                INSERT INTO assets (asset_tag, name, category_id, manufacturer, model, condition, status)
                SELECT ?, 'Race Test Asset', id, 'Test', 'Test model', 'GOOD', 'AVAILABLE'
                FROM asset_categories WHERE code = 'LAPTOP' RETURNING id
                """, UUID.class, "RACE-" + suffix);
        UserPrincipal actor = createActor(suffix);

        Runnable grant;
        if (operation.equals("TRANSFER")) {
            UUID currentHolder = createEmployee(department, "SOURCE-" + suffix);
            UUID original = assignments.assign(new CreateAssignmentRequest(asset, currentHolder, null, null, null),
                    actor, "127.0.0.1").id();
            grant = () -> assignments.transferAsset(original,
                    new TransferAssignmentRequest(recipient, null, null, null, null, null), actor, "127.0.0.1");
        } else {
            grant = () -> assignments.assign(new CreateAssignmentRequest(asset, recipient, null, null, null),
                    actor, "127.0.0.1");
        }
        Runnable deactivate = () -> employees.updateStatus(recipient,
                new EmployeeStatusUpdateRequest(EmploymentStatus.INACTIVE, null), actor, "127.0.0.1");
        Runnable first = deactivateFirst ? deactivate : grant;
        Runnable second = deactivateFirst ? grant : deactivate;

        try (var executor = Executors.newSingleThreadExecutor()) {
            var blocked = transactions.execute(status -> {
                int firstPid = jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class);
                first.run();
                var pending = executor.submit(second);
                // Hold the first transaction open until the second command has reached the database lock.
                await().atMost(Duration.ofSeconds(8)).until(() -> Boolean.TRUE.equals(jdbc.queryForObject("""
                        SELECT EXISTS (SELECT 1 FROM pg_stat_activity WHERE ? = ANY(pg_blocking_pids(pid)))
                        """, Boolean.class, firstPid)));
                return pending;
            });

            assertThatThrownBy(() -> blocked.get(8, TimeUnit.SECONDS))
                    .isInstanceOf(ExecutionException.class)
                    .hasCauseInstanceOf(BusinessRuleException.class)
                    .hasRootCauseMessage(deactivateFirst
                            ? "Assets can only be " + (operation.equals("TRANSFER") ? "transferred" : "assigned") + " to ACTIVE employees"
                            : "Cannot deactivate an employee with active asset assignments. Return or transfer assigned equipment first.");
        }

        assertThat(jdbc.queryForObject("SELECT employment_status FROM employees WHERE id = ?", String.class, recipient))
                .isEqualTo(deactivateFirst ? "INACTIVE" : "ACTIVE");
        assertThat(jdbc.queryForObject("""
                SELECT COUNT(*) FROM asset_assignments WHERE asset_id = ? AND employee_id = ? AND status = 'ACTIVE'
                """, Long.class, asset, recipient)).isEqualTo(deactivateFirst ? 0L : 1L);
    }

    private UUID createEmployee(UUID department, String code) {
        return jdbc.queryForObject("""
                INSERT INTO employees (employee_code, first_name, last_name, work_email, job_title,
                                       department_id, employment_status, hire_date)
                VALUES (?, 'Race', 'Test', ?, 'Engineer', ?, 'ACTIVE', CURRENT_DATE) RETURNING id
                """, UUID.class, code, code + "@example.test", department);
    }

    private UserPrincipal createActor(String suffix) {
        User user = new User();
        user.setUsername("race-" + suffix);
        user.setEmail(user.getUsername() + "@example.test");
        user.setPasswordHash("unused-by-service-test");
        user.setId(jdbc.queryForObject("""
                INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?) RETURNING id
                """, UUID.class, user.getUsername(), user.getEmail(), user.getPasswordHash()));
        return UserPrincipal.from(user);
    }
}
