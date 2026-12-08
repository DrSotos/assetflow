package com.assetflow.assignment.service;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCategory;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.dto.CreateAssignmentRequest;
import com.assetflow.assignment.dto.ReturnAssignmentRequest;
import com.assetflow.assignment.dto.TransferAssignmentRequest;
import com.assetflow.assignment.entity.AssetAssignment;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.department.entity.Department;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.repository.MaintenanceRepository;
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

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AssignmentServiceTest {

    @Mock
    private AssetAssignmentRepository assignmentRepository;
    @Mock
    private AssetRepository assetRepository;
    @Mock
    private EmployeeRepository employeeRepository;
    @Mock
    private MaintenanceRepository maintenanceRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private AuditLogService auditLogService;
    @Mock
    private NotificationService notificationService;

    private AssignmentService assignmentService;
    private User actorUser;
    private UserPrincipal actorPrincipal;
    private Asset asset;
    private Employee employee1;
    private Employee employee2;

    @BeforeEach
    void setUp() {
        assignmentService = new AssignmentService(
                org.mockito.Mockito.mock(DepartureAccess.class), new com.assetflow.config.BusinessDate("UTC"),
                assignmentRepository, assetRepository, employeeRepository,
                maintenanceRepository, userRepository, new AssignmentMapper(),
                auditLogService, notificationService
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

        AssetCategory category = new AssetCategory();
        category.setId(UUID.randomUUID());
        category.setCode("LAPTOP");
        category.setName("Laptops");

        Department dept = new Department();
        dept.setId(UUID.randomUUID());
        dept.setName("Engineering");

        asset = new Asset();
        asset.setId(UUID.randomUUID());
        asset.setAssetTag("AF-LAP-001");
        asset.setName("MacBook Pro");
        asset.setCategory(category);
        asset.setCondition(AssetCondition.EXCELLENT);
        asset.setStatus(AssetStatus.AVAILABLE);

        employee1 = new Employee();
        employee1.setId(UUID.randomUUID());
        employee1.setEmployeeCode("EMP-001");
        employee1.setFirstName("Elena");
        employee1.setLastName("P");
        employee1.setDepartment(dept);
        employee1.setEmploymentStatus(EmploymentStatus.ACTIVE);

        employee2 = new Employee();
        employee2.setId(UUID.randomUUID());
        employee2.setEmployeeCode("EMP-002");
        employee2.setFirstName("Nikos");
        employee2.setLastName("G");
        employee2.setDepartment(dept);
        employee2.setEmploymentStatus(EmploymentStatus.ACTIVE);
    }

    @Test
    void shouldRejectAssigningAssetUnderMaintenance() {
        when(employeeRepository.findByIdForUpdate(employee1.getId())).thenReturn(Optional.of(employee1));
        when(assetRepository.findByIdForUpdate(asset.getId())).thenReturn(Optional.of(asset));
        when(maintenanceRepository.existsByAssetIdAndStatusIn(
                asset.getId(), List.of(MaintenanceStatus.REPORTED, MaintenanceStatus.IN_PROGRESS)))
                .thenReturn(true);

        assertThatThrownBy(() -> assignmentService.assign(
                new CreateAssignmentRequest(asset.getId(), employee1.getId(), LocalDate.now(), null, null),
                actorPrincipal, "127.0.0.1"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("active maintenance");
    }

    @Test
    void shouldTransitionAssetToInRepairWhenReturnedDamaged() {
        asset.setStatus(AssetStatus.ASSIGNED);
        asset.setCurrentEmployee(employee1);

        AssetAssignment active = new AssetAssignment();
        active.setId(UUID.randomUUID());
        active.setAsset(asset);
        active.setEmployee(employee1);
        active.setAssignedByUser(actorUser);
        active.setAssignmentDate(LocalDate.now().minusDays(10));
        active.setStatus(AssignmentStatus.ACTIVE);

        when(assignmentRepository.findAssetIdById(active.getId())).thenReturn(Optional.of(asset.getId()));
        when(assignmentRepository.findWithDetailsById(active.getId())).thenReturn(Optional.of(active));
        when(assetRepository.findByIdForUpdate(asset.getId())).thenReturn(Optional.of(asset));
        when(userRepository.getReferenceById(actorUser.getId())).thenReturn(actorUser);
        when(maintenanceRepository.existsByAssetIdAndStatusIn(any(), any())).thenReturn(false);

        var response = assignmentService.returnAsset(
                active.getId(),
                new ReturnAssignmentRequest(LocalDate.now(), AssetCondition.DAMAGED, "Cracked screen"),
                actorPrincipal, "127.0.0.1");

        assertThat(response.status()).isEqualTo(AssignmentStatus.RETURNED);
        assertThat(asset.getStatus()).isEqualTo(AssetStatus.IN_REPAIR);
        assertThat(asset.getCurrentEmployee()).isNull();
    }

    @Test
    void shouldCloseOldAssignmentAndCreateNewOneDuringTransfer() {
        asset.setStatus(AssetStatus.ASSIGNED);
        asset.setCurrentEmployee(employee1);

        AssetAssignment active = new AssetAssignment();
        active.setId(UUID.randomUUID());
        active.setAsset(asset);
        active.setEmployee(employee1);
        active.setAssignedByUser(actorUser);
        active.setAssignmentDate(LocalDate.now().minusDays(5));
        active.setStatus(AssignmentStatus.ACTIVE);

        when(assignmentRepository.findAssetIdById(active.getId())).thenReturn(Optional.of(asset.getId()));
        when(assignmentRepository.findWithDetailsById(active.getId())).thenReturn(Optional.of(active));
        when(assetRepository.findByIdForUpdate(asset.getId())).thenReturn(Optional.of(asset));
        when(maintenanceRepository.existsByAssetIdAndStatusIn(any(), any())).thenReturn(false);
        when(employeeRepository.findByIdForUpdate(employee2.getId())).thenReturn(Optional.of(employee2));
        when(userRepository.getReferenceById(actorUser.getId())).thenReturn(actorUser);
        when(assignmentRepository.save(any(AssetAssignment.class))).thenAnswer(inv -> {
            AssetAssignment a = inv.getArgument(0);
            a.setId(UUID.randomUUID());
            return a;
        });

        var result = assignmentService.transferAsset(
                active.getId(),
                new TransferAssignmentRequest(employee2.getId(), LocalDate.now(), null, AssetCondition.GOOD, "Handover", "New owner"),
                actorPrincipal, "127.0.0.1"
        );

        assertThat(active.getStatus()).isEqualTo(AssignmentStatus.TRANSFERRED);
        assertThat(result.status()).isEqualTo(AssignmentStatus.ACTIVE);
        assertThat(result.employeeId()).isEqualTo(employee2.getId());
        assertThat(asset.getCurrentEmployee()).isEqualTo(employee2);
        verify(assignmentRepository, times(1)).saveAndFlush(active);
        verify(assignmentRepository, times(1)).save(any(AssetAssignment.class));
    }
}
