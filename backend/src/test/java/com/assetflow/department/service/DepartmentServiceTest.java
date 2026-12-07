package com.assetflow.department.service;

import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.department.dto.DepartmentRequest;
import com.assetflow.department.dto.DepartmentResponse;
import com.assetflow.department.entity.Department;
import com.assetflow.department.repository.DepartmentRepository;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.mapper.EmployeeMapper;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.assertArg;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DepartmentServiceTest {

    @Mock
    private DepartmentRepository departmentRepository;
    @Mock
    private EmployeeRepository employeeRepository;
    @Mock
    private AssetRepository assetRepository;
    @Mock
    private AuditLogService auditLogService;

    private DepartmentService departmentService;
    private UserPrincipal adminPrincipal;

    @BeforeEach
    void setUp() {
        departmentService = new DepartmentService(
                departmentRepository, employeeRepository, assetRepository, new EmployeeMapper(), auditLogService);

        Role role = new Role();
        role.setName(RoleName.IT_ADMIN);
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername("it.admin");
        user.setEmail("it.admin@assetflow.local");
        user.setPasswordHash("x");
        user.setRoles(Set.of(role));
        adminPrincipal = UserPrincipal.from(user);
    }

    @Test
    void shouldCreateDepartmentWithNormalizedUppercaseCodeAndAuditLog() {
        UUID managerId = UUID.randomUUID();
        Employee manager = new Employee();
        manager.setId(managerId);
        manager.setFirstName("Elena");
        manager.setLastName("Papadopoulou");

        DepartmentRequest request = new DepartmentRequest(" eng ", "Engineering", "Core engineering", managerId);

        when(departmentRepository.existsByCodeIgnoreCase("ENG")).thenReturn(false);
        when(departmentRepository.existsByNameIgnoreCase("Engineering")).thenReturn(false);
        when(employeeRepository.findById(managerId)).thenReturn(Optional.of(manager));
        when(departmentRepository.save(any(Department.class))).thenAnswer(inv -> {
            Department d = inv.getArgument(0);
            d.setId(UUID.randomUUID());
            return d;
        });

        DepartmentResponse response = departmentService.create(request, adminPrincipal, "127.0.0.1");

        assertThat(response.code()).isEqualTo("ENG");
        assertThat(response.managerName()).isEqualTo("Elena Papadopoulou");
        verify(auditLogService).record(eq(adminPrincipal.getId()), eq("it.admin"),
                eq("DEPARTMENT_CREATED"), eq("DEPARTMENT"), eq(response.id()), any(), any(), any(), eq("127.0.0.1"));
    }

    @Test
    void shouldRejectDuplicateDepartmentCode() {
        DepartmentRequest request = new DepartmentRequest("ENG", "Engineering", null, null);
        when(departmentRepository.existsByCodeIgnoreCase("ENG")).thenReturn(true);

        assertThatThrownBy(() -> departmentService.create(request, adminPrincipal, "127.0.0.1"))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("ENG");
    }

    @Test
    void shouldThrowNotFoundWhenUpdatingMissingDepartment() {
        UUID missingId = UUID.randomUUID();
        when(departmentRepository.findWithManagerById(missingId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> departmentService.update(
                missingId, new DepartmentRequest("IT", "IT Ops", null, null), adminPrincipal, "127.0.0.1"))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void shouldAuditManagerAndDescriptionChangesWithoutRenamingDepartment() {
        UUID id = UUID.randomUUID();
        Department department = new Department();
        department.setId(id);
        department.setCode("IT");
        department.setName("IT Ops");
        department.setDescription("Original description");
        Employee manager = new Employee();
        manager.setId(UUID.randomUUID());
        manager.setFirstName("QA");
        manager.setLastName("Manager");
        when(departmentRepository.findWithManagerById(id)).thenReturn(Optional.of(department));
        when(employeeRepository.findById(manager.getId())).thenReturn(Optional.of(manager));
        when(departmentRepository.save(department)).thenReturn(department);

        departmentService.update(id, new DepartmentRequest("IT", "IT Ops", "New description", manager.getId()),
                adminPrincipal, "127.0.0.1");

        verify(auditLogService).record(eq(adminPrincipal.getId()), eq("it.admin"), eq("DEPARTMENT_UPDATED"),
                eq("DEPARTMENT"), eq(id), any(),
                assertArg(before -> assertThat(before).containsEntry("managerId", null).containsEntry("description", "Original description")),
                assertArg(after -> assertThat(after).containsEntry("managerId", manager.getId().toString())
                        .containsEntry("managerName", "QA Manager").containsEntry("description", "New description")),
                eq("127.0.0.1"));
    }

    @Test
    void shouldAggregateEmployeeCountsInBatchWhenListingDepartments() {
        Department dept = new Department();
        dept.setId(UUID.randomUUID());
        dept.setCode("ENG");
        dept.setName("Engineering");

        when(departmentRepository.search(null, PageRequest.of(0, 20)))
                .thenReturn(new PageImpl<>(List.of(dept)));
        when(employeeRepository.countEmployeesByDepartmentIds(List.of(dept.getId())))
                .thenReturn(List.<Object[]>of(new Object[]{dept.getId(), 14L}));

        PageResponse<DepartmentResponse> page = departmentService.findAll(null, PageRequest.of(0, 20));

        assertThat(page.content()).hasSize(1);
        assertThat(page.content().getFirst().employeeCount()).isEqualTo(14L);
    }
}
