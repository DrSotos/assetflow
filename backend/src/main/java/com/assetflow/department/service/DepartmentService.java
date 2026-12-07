package com.assetflow.department.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.department.dto.DepartmentRequest;
import com.assetflow.department.dto.DepartmentResponse;
import com.assetflow.department.entity.Department;
import com.assetflow.department.repository.DepartmentRepository;
import com.assetflow.employee.dto.EmployeeResponse;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.mapper.EmployeeMapper;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DepartmentService {

    private final DepartmentRepository departmentRepository;
    private final EmployeeRepository employeeRepository;
    private final AssetRepository assetRepository;
    private final EmployeeMapper employeeMapper;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public PageResponse<DepartmentResponse> findAll(String search, Pageable pageable) {
        String pattern = (search == null || search.isBlank())
                ? null
                : "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
        Page<Department> page = departmentRepository.search(pattern, pageable);

        Map<UUID, Long> countsByDept = new HashMap<>();
        List<UUID> deptIds = page.getContent().stream().map(Department::getId).toList();
        if (!deptIds.isEmpty()) {
            for (Object[] row : employeeRepository.countEmployeesByDepartmentIds(deptIds)) {
                countsByDept.put((UUID) row[0], (Long) row[1]);
            }
        }

        return PageResponse.from(page, dept -> toResponse(dept, countsByDept.getOrDefault(dept.getId(), 0L)));
    }

    @Transactional(readOnly = true)
    public DepartmentResponse findById(UUID id) {
        Department department = departmentRepository.findWithManagerById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department", id));
        long count = employeeRepository.countByDepartmentId(id);
        return toResponse(department, count);
    }

    @Transactional
    public DepartmentResponse create(DepartmentRequest request, UserPrincipal actor, String clientIp) {
        String code = request.code().trim().toUpperCase(Locale.ROOT);
        String name = request.name().trim();

        if (departmentRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Department code already exists: " + code);
        }
        if (departmentRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Department name already exists: " + name);
        }

        Department department = new Department();
        department.setCode(code);
        department.setName(name);
        department.setDescription(trimToNull(request.description()));
        department.setManager(resolveManager(request.managerId()));

        Department saved = departmentRepository.save(department);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "DEPARTMENT_CREATED", "DEPARTMENT", saved.getId(),
                "Created department " + saved.getName(), null, Map.of("code", saved.getCode(), "name", saved.getName()), clientIp
        );

        return toResponse(saved, 0L);
    }

    @Transactional
    public DepartmentResponse update(UUID id, DepartmentRequest request, UserPrincipal actor, String clientIp) {
        Department department = departmentRepository.findWithManagerById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Department", id));

        String code = request.code().trim().toUpperCase(Locale.ROOT);
        String name = request.name().trim();

        if (!department.getCode().equalsIgnoreCase(code) && departmentRepository.existsByCodeIgnoreCase(code)) {
            throw new ConflictException("Department code already exists: " + code);
        }
        if (!department.getName().equalsIgnoreCase(name) && departmentRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Department name already exists: " + name);
        }

        Map<String, Object> oldValues = auditSnapshot(department);

        department.setCode(code);
        department.setName(name);
        department.setDescription(trimToNull(request.description()));
        department.setManager(resolveManager(request.managerId()));

        Department saved = departmentRepository.save(department);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "DEPARTMENT_UPDATED", "DEPARTMENT", saved.getId(),
                "Updated department " + saved.getName(),
                oldValues, auditSnapshot(saved), clientIp
        );

        return toResponse(saved, employeeRepository.countByDepartmentId(id));
    }

    @Transactional(readOnly = true)
    public PageResponse<EmployeeResponse> findEmployees(UUID departmentId, Pageable pageable) {
        if (!departmentRepository.existsById(departmentId)) {
            throw new ResourceNotFoundException("Department", departmentId);
        }
        Page<Employee> page = employeeRepository.findByDepartmentId(departmentId, pageable);

        Map<UUID, Long> assetCounts = new HashMap<>();
        List<UUID> employeeIds = page.getContent().stream().map(Employee::getId).toList();
        if (!employeeIds.isEmpty()) {
            for (Object[] row : assetRepository.countAssignedAssetsByEmployeeIds(employeeIds)) {
                assetCounts.put((UUID) row[0], (Long) row[1]);
            }
        }

        return PageResponse.from(page, emp -> employeeMapper.toResponse(emp, assetCounts.getOrDefault(emp.getId(), 0L)));
    }

    private Employee resolveManager(UUID managerId) {
        if (managerId == null) {
            return null;
        }
        return employeeRepository.findById(managerId)
                .orElseThrow(() -> new ResourceNotFoundException("Manager employee", managerId));
    }

    private Map<String, Object> auditSnapshot(Department department) {
        Employee manager = department.getManager();
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("code", department.getCode());
        snapshot.put("name", department.getName());
        snapshot.put("description", department.getDescription());
        snapshot.put("managerId", manager == null ? null : manager.getId().toString());
        snapshot.put("managerName", manager == null ? null : manager.getFullName());
        return snapshot;
    }

    private DepartmentResponse toResponse(Department dept, long employeeCount) {
        return new DepartmentResponse(
                dept.getId(),
                dept.getCode(),
                dept.getName(),
                dept.getDescription(),
                dept.getManager() != null ? dept.getManager().getId() : null,
                dept.getManager() != null ? dept.getManager().getFullName() : null,
                employeeCount,
                dept.getCreatedAt(),
                dept.getUpdatedAt()
        );
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
