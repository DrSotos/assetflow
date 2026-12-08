package com.assetflow.license.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.crypto.AesGcmEncryptionService;
import com.assetflow.config.AppProperties;
import com.assetflow.department.entity.Department;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.license.dto.LicenseAllocateRequest;
import com.assetflow.license.entity.LicenseAssignment;
import com.assetflow.license.entity.LicenseAssignmentStatus;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.LicenseType;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.mapper.LicenseMapper;
import com.assetflow.license.repository.LicenseAssignmentRepository;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.notification.service.NotificationService;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import com.assetflow.employee.service.DepartureAccess;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SoftwareLicenseServiceTest {

    @Mock
    private SoftwareLicenseRepository licenseRepository;
    @Mock
    private LicenseAssignmentRepository licenseAssignmentRepository;
    @Mock
    private EmployeeRepository employeeRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditLogService auditLogService;
    @Mock
    private NotificationService notificationService;

    private SoftwareLicenseService licenseService;
    private User actorUser;
    private UserPrincipal actorPrincipal;
    private Employee employee;
    private SoftwareLicense license;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(
                null,
                new AppProperties.SecurityProperties("MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=", null),
                new AppProperties.NotificationProperties(30, 30, 2)
        );
        AesGcmEncryptionService encryptionService = new AesGcmEncryptionService(props);
        ReflectionTestUtils.invokeMethod(encryptionService, "init");

        licenseService = new SoftwareLicenseService(
                org.mockito.Mockito.mock(DepartureAccess.class),
                licenseRepository, licenseAssignmentRepository, employeeRepository, userRepository,
                encryptionService, new LicenseMapper(encryptionService, props),
                auditLogService, notificationService, props
        );

        Role role = new Role();
        role.setName(RoleName.IT_ADMIN);
        actorUser = new User();
        actorUser.setId(UUID.randomUUID());
        actorUser.setUsername("it.admin");
        actorUser.setEmail("it.admin@assetflow.local");
        actorUser.setPasswordHash("x");
        actorUser.setRoles(Set.of(role));
        actorPrincipal = UserPrincipal.from(actorUser);

        Department dept = new Department();
        dept.setName("Engineering");
        employee = new Employee();
        employee.setId(UUID.randomUUID());
        employee.setEmployeeCode("EMP-01");
        employee.setFirstName("Elena");
        employee.setLastName("P");
        employee.setDepartment(dept);
        employee.setEmploymentStatus(EmploymentStatus.ACTIVE);

        license = new SoftwareLicense();
        license.setId(UUID.randomUUID());
        license.setSoftwareName("JetBrains");
        license.setSoftwareVendor("JetBrains");
        license.setLicenseType(LicenseType.SUBSCRIPTION);
        license.setTotalPurchasedSeats(2);
        license.setAllocatedSeats(1);
        license.setPurchaseDate(LocalDate.now().minusMonths(1));
        license.setExpirationDate(LocalDate.now().plusMonths(11));
        license.setStatus(LicenseStatus.ACTIVE);
    }

    @Test
    void shouldRejectAllocationWhenSeatCapacityIsFull() {
        license.setAllocatedSeats(2);
        when(employeeRepository.findByIdForUpdate(employee.getId())).thenReturn(Optional.of(employee));
        when(licenseRepository.findByIdForUpdate(license.getId())).thenReturn(Optional.of(license));

        assertThatThrownBy(() -> licenseService.assign(
                license.getId(), new LicenseAllocateRequest(employee.getId(), null), actorPrincipal, "127.0.0.1"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("no available seats");
    }

    @Test
    void shouldRejectAllocationWhenLicenseIsExpired() {
        license.setExpirationDate(LocalDate.now().minusDays(1));
        when(employeeRepository.findByIdForUpdate(employee.getId())).thenReturn(Optional.of(employee));
        when(licenseRepository.findByIdForUpdate(license.getId())).thenReturn(Optional.of(license));

        assertThatThrownBy(() -> licenseService.assign(
                license.getId(), new LicenseAllocateRequest(employee.getId(), null), actorPrincipal, "127.0.0.1"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("expired");
    }

    @Test
    void shouldIncrementAllocatedSeatsOnSuccessfulAssignment() {
        when(licenseRepository.findByIdForUpdate(license.getId())).thenReturn(Optional.of(license));
        when(employeeRepository.findByIdForUpdate(employee.getId())).thenReturn(Optional.of(employee));
        when(licenseAssignmentRepository.existsByLicenseIdAndEmployeeIdAndStatus(
                license.getId(), employee.getId(), LicenseAssignmentStatus.ACTIVE)).thenReturn(false);
        when(userRepository.getReferenceById(actorUser.getId())).thenReturn(actorUser);
        when(licenseAssignmentRepository.save(any(LicenseAssignment.class))).thenAnswer(inv -> {
            LicenseAssignment la = inv.getArgument(0);
            la.setId(UUID.randomUUID());
            return la;
        });

        var result = licenseService.assign(
                license.getId(), new LicenseAllocateRequest(employee.getId(), "Dev seat"), actorPrincipal, "127.0.0.1");

        assertThat(result.status()).isEqualTo(LicenseAssignmentStatus.ACTIVE);
        assertThat(license.getAllocatedSeats()).isEqualTo(2);
    }
}
