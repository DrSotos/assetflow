package com.assetflow.employee.service;

import com.assetflow.asset.mapper.AssetMapper;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.crypto.AesGcmEncryptionService;
import com.assetflow.config.AppProperties;
import com.assetflow.department.entity.Department;
import com.assetflow.department.repository.DepartmentRepository;
import com.assetflow.employee.dto.EmployeeStatusUpdateRequest;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.mapper.EmployeeMapper;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.license.entity.LicenseAssignment;
import com.assetflow.license.entity.LicenseAssignmentStatus;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.mapper.LicenseMapper;
import com.assetflow.license.repository.LicenseAssignmentRepository;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.location.repository.LocationRepository;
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
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class EmployeeServiceTest {

    @Mock
    private EmployeeRepository employeeRepository;
    @Mock
    private DepartmentRepository departmentRepository;
    @Mock
    private LocationRepository locationRepository;
    @Mock
    private AssetRepository assetRepository;
    @Mock
    private AssetAssignmentRepository assetAssignmentRepository;
    @Mock
    private LicenseAssignmentRepository licenseAssignmentRepository;
    @Mock
    private SoftwareLicenseRepository softwareLicenseRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditLogService auditLogService;

    private EmployeeService employeeService;
    private User hrUser;
    private UserPrincipal hrPrincipal;
    private Employee employee;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(
                null,
                new AppProperties.SecurityProperties("MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=", null),
                new AppProperties.NotificationProperties(30, 30, 2)
        );
        AesGcmEncryptionService encryptionService = new AesGcmEncryptionService(props);
        ReflectionTestUtils.invokeMethod(encryptionService, "init");

        employeeService = new EmployeeService(
                org.mockito.Mockito.mock(DepartureAccess.class),
                employeeRepository, departmentRepository, locationRepository,
                assetRepository, assetAssignmentRepository, licenseAssignmentRepository,
                softwareLicenseRepository, userRepository,
                new EmployeeMapper(), new AssetMapper(props), new AssignmentMapper(),
                new LicenseMapper(encryptionService, props), auditLogService
        );

        Role role = new Role();
        role.setName(RoleName.HR_MANAGER);
        hrUser = new User();
        hrUser.setId(UUID.randomUUID());
        hrUser.setUsername("hr");
        hrUser.setEmail("hr@assetflow.local");
        hrUser.setPasswordHash("x");
        hrUser.setRoles(Set.of(role));
        hrPrincipal = UserPrincipal.from(hrUser);

        Department dept = new Department();
        dept.setId(UUID.randomUUID());
        dept.setName("Engineering");

        employee = new Employee();
        employee.setId(UUID.randomUUID());
        employee.setEmployeeCode("EMP-01");
        employee.setFirstName("Elena");
        employee.setLastName("P");
        employee.setDepartment(dept);
        employee.setEmploymentStatus(EmploymentStatus.ACTIVE);
    }

    @Test
    void shouldBlockDeactivatingEmployeeWithActiveAssetAssignments() {
        when(employeeRepository.findByIdForUpdate(employee.getId())).thenReturn(Optional.of(employee));
        when(assetAssignmentRepository.existsByEmployeeIdAndStatus(employee.getId(), AssignmentStatus.ACTIVE))
                .thenReturn(true);

        assertThatThrownBy(() -> employeeService.updateStatus(
                employee.getId(),
                new EmployeeStatusUpdateRequest(EmploymentStatus.INACTIVE, LocalDate.now()),
                hrPrincipal, "127.0.0.1"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("active asset assignments");
    }

    @Test
    void shouldRevokeActiveSoftwareLicensesWhenEmployeeIsDeactivated() {
        SoftwareLicense license = new SoftwareLicense();
        license.setId(UUID.randomUUID());
        license.setSoftwareName("JetBrains");
        license.setAllocatedSeats(3);

        LicenseAssignment activeLic = new LicenseAssignment();
        activeLic.setId(UUID.randomUUID());
        activeLic.setLicense(license);
        activeLic.setEmployee(employee);
        activeLic.setStatus(LicenseAssignmentStatus.ACTIVE);

        when(employeeRepository.findByIdForUpdate(employee.getId())).thenReturn(Optional.of(employee));
        when(assetAssignmentRepository.existsByEmployeeIdAndStatus(employee.getId(), AssignmentStatus.ACTIVE))
                .thenReturn(false);
        when(licenseAssignmentRepository.findByEmployeeIdAndStatus(employee.getId(), LicenseAssignmentStatus.ACTIVE))
                .thenReturn(List.of(activeLic));
        when(userRepository.getReferenceById(hrUser.getId())).thenReturn(hrUser);
        when(softwareLicenseRepository.findByIdForUpdate(license.getId())).thenReturn(Optional.of(license));
        when(employeeRepository.save(employee)).thenReturn(employee);
        when(assetRepository.findByCurrentEmployeeId(employee.getId())).thenReturn(List.of());

        var result = employeeService.updateStatus(
                employee.getId(),
                new EmployeeStatusUpdateRequest(EmploymentStatus.INACTIVE, LocalDate.now()),
                hrPrincipal, "127.0.0.1"
        );

        assertThat(result.employmentStatus()).isEqualTo(EmploymentStatus.INACTIVE);
        assertThat(activeLic.getStatus()).isEqualTo(LicenseAssignmentStatus.REVOKED);
        assertThat(license.getAllocatedSeats()).isEqualTo(2);
    }
}
