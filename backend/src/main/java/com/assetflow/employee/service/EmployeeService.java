package com.assetflow.employee.service;

import com.assetflow.asset.dto.AssetResponse;
import com.assetflow.asset.mapper.AssetMapper;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.department.entity.Department;
import com.assetflow.department.repository.DepartmentRepository;
import com.assetflow.employee.dto.EmployeeRequest;
import com.assetflow.employee.dto.EmployeeResponse;
import com.assetflow.employee.dto.EmployeeStatusUpdateRequest;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.entity.WorkforceView;
import com.assetflow.employee.mapper.EmployeeMapper;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.employee.repository.EmployeeSpecifications;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ForbiddenException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.license.dto.LicenseAssignmentResponse;
import com.assetflow.license.mapper.LicenseMapper;
import com.assetflow.license.repository.LicenseAssignmentRepository;
import com.assetflow.location.entity.Location;
import com.assetflow.location.repository.LocationRepository;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class EmployeeService {

    private final DepartureAccess departureAccess;

    private final EmployeeRepository employeeRepository;
    private final DepartmentRepository departmentRepository;
    private final LocationRepository locationRepository;
    private final AssetRepository assetRepository;
    private final AssetAssignmentRepository assetAssignmentRepository;
    private final LicenseAssignmentRepository licenseAssignmentRepository;
    private final EmployeeMapper employeeMapper;
    private final AssetMapper assetMapper;
    private final AssignmentMapper assignmentMapper;
    private final LicenseMapper licenseMapper;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public PageResponse<EmployeeResponse> findAll(
            String search,
            UUID departmentId,
            WorkforceView workforce,
            boolean assignable,
            boolean openOffboarding,
            Pageable pageable
    ) {
        var today = departureAccess.today();
        var filters = EmployeeSpecifications.withFilters(search, departmentId, null)
                .and(EmployeeSpecifications.workforce(workforce, today));
        if (assignable) {
            filters = filters.and(departureAccess.eligibleEmployees());
        }
        if (openOffboarding) {
            filters = filters.and(EmployeeSpecifications.openOffboarding());
        }
        Page<Employee> page = employeeRepository.findAll(filters, pageable);

        Map<UUID, Long> assetCounts = new HashMap<>();
        List<UUID> employeeIds = page.getContent().stream().map(Employee::getId).toList();
        if (!employeeIds.isEmpty()) {
            for (Object[] row : assetRepository.countAssignedAssetsByEmployeeIds(employeeIds)) {
                assetCounts.put((UUID) row[0], (Long) row[1]);
            }
        }

        var effectiveDepartures = departureAccess.effectiveDepartures(employeeIds, today);
        return PageResponse.from(page, emp -> employeeMapper.toResponse(emp, assetCounts.getOrDefault(emp.getId(), 0L),
                effectiveDepartures.get(emp.getId())));
    }

    @Transactional(readOnly = true)
    public EmployeeResponse findById(UUID id, UserPrincipal currentUser) {
        enforceEmployeeReadAccess(id, currentUser);
        Employee employee = employeeRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", id));
        long assetCount = assetRepository.findByCurrentEmployeeId(id).size();
        return employeeMapper.toResponse(employee, assetCount);
    }

    @Transactional
    public EmployeeResponse create(EmployeeRequest request, UserPrincipal actor, String clientIp) {
        String code = request.employeeCode().trim().toUpperCase(Locale.ROOT);
        String email = request.workEmail().trim().toLowerCase(Locale.ROOT);

        if (employeeRepository.existsByEmployeeCodeIgnoreCase(code)) {
            throw new ConflictException("Employee code already exists: " + code);
        }
        if (employeeRepository.existsByWorkEmailIgnoreCase(email)) {
            throw new ConflictException("Work email already exists: " + email);
        }

        Department department = departmentRepository.findById(request.departmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Department", request.departmentId()));
        Location location = resolveLocation(request.officeLocationId());

        Employee employee = new Employee();
        employee.setEmployeeCode(code);
        employee.setFirstName(request.firstName().trim());
        employee.setLastName(request.lastName().trim());
        employee.setWorkEmail(email);
        employee.setPhoneNumber(trimToNull(request.phoneNumber()));
        employee.setJobTitle(request.jobTitle().trim());
        employee.setDepartment(department);
        employee.setOfficeLocation(location);
        employee.setEmploymentStatus(request.employmentStatus() != null
                ? request.employmentStatus()
                : EmploymentStatus.ACTIVE);
        employee.setHireDate(request.hireDate());

        Employee saved = employeeRepository.save(employee);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "EMPLOYEE_CREATED", "EMPLOYEE", saved.getId(),
                "Created employee " + saved.getEmployeeCode() + " (" + saved.getFullName() + ")",
                null, employeeAuditSnapshot(saved), clientIp
        );

        return employeeMapper.toResponse(saved, 0L);
    }

    @Transactional
    public EmployeeResponse update(UUID id, EmployeeRequest request, UserPrincipal actor, String clientIp) {
        Employee employee = employeeRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", id));

        String code = request.employeeCode().trim().toUpperCase(Locale.ROOT);
        String email = request.workEmail().trim().toLowerCase(Locale.ROOT);

        if (!employee.getEmployeeCode().equalsIgnoreCase(code)
                && employeeRepository.existsByEmployeeCodeIgnoreCase(code)) {
            throw new ConflictException("Employee code already exists: " + code);
        }
        if (!employee.getWorkEmail().equalsIgnoreCase(email)
                && employeeRepository.existsByWorkEmailIgnoreCase(email)) {
            throw new ConflictException("Work email already exists: " + email);
        }

        Map<String, Object> oldSnapshot = employeeAuditSnapshot(employee);

        Department department = departmentRepository.findById(request.departmentId())
                .orElseThrow(() -> new ResourceNotFoundException("Department", request.departmentId()));
        Location location = resolveLocation(request.officeLocationId());

        employee.setEmployeeCode(code);
        employee.setFirstName(request.firstName().trim());
        employee.setLastName(request.lastName().trim());
        employee.setWorkEmail(email);
        employee.setPhoneNumber(trimToNull(request.phoneNumber()));
        employee.setJobTitle(request.jobTitle().trim());
        employee.setDepartment(department);
        employee.setOfficeLocation(location);
        employee.setHireDate(request.hireDate());

        Employee saved = employeeRepository.save(employee);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "EMPLOYEE_UPDATED", "EMPLOYEE", saved.getId(),
                "Updated employee " + saved.getEmployeeCode(),
                oldSnapshot, employeeAuditSnapshot(saved), clientIp
        );

        long assetCount = assetRepository.findByCurrentEmployeeId(id).size();
        return employeeMapper.toResponse(saved, assetCount);
    }

    @Transactional
    public EmployeeResponse updateStatus(
            UUID id,
            EmployeeStatusUpdateRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        Employee employee = employeeRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", id));

        departureAccess.requireEligible(id);
        EmploymentStatus previousStatus = employee.getEmploymentStatus();
        EmploymentStatus targetStatus = request.status();

        if (targetStatus == EmploymentStatus.INACTIVE) {
            throw new BusinessRuleException("Use employee offboarding to set a departure date");
        }
        if (previousStatus == EmploymentStatus.INACTIVE) {
            employee.setTerminatedAt(null);
        }

        employee.setEmploymentStatus(targetStatus);
        Employee saved = employeeRepository.save(employee);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "EMPLOYEE_STATUS_UPDATED", "EMPLOYEE", saved.getId(),
                "Changed employee status from " + previousStatus + " to " + targetStatus,
                Map.of("employmentStatus", previousStatus.name()),
                Map.of("employmentStatus", targetStatus.name()),
                clientIp
        );

        long assetCount = assetRepository.findByCurrentEmployeeId(id).size();
        return employeeMapper.toResponse(saved, assetCount);
    }

    @Transactional(readOnly = true)
    public List<AssetResponse> findAssignedAssets(UUID employeeId, UserPrincipal currentUser) {
        enforceEmployeeReadAccess(employeeId, currentUser);
        ensureEmployeeExists(employeeId);
        return assetRepository.findByCurrentEmployeeId(employeeId).stream()
                .map(assetMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<AssignmentResponse> findAssignments(
            UUID employeeId, Pageable pageable, UserPrincipal currentUser) {
        enforceEmployeeReadAccess(employeeId, currentUser);
        ensureEmployeeExists(employeeId);
        return PageResponse.from(
                assetAssignmentRepository.findByEmployeeIdOrderByCreatedAtDesc(employeeId, pageable),
                assignmentMapper::toResponse
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<LicenseAssignmentResponse> findLicenses(
            UUID employeeId, Pageable pageable, UserPrincipal currentUser) {
        enforceEmployeeReadAccess(employeeId, currentUser);
        ensureEmployeeExists(employeeId);
        return PageResponse.from(
                licenseAssignmentRepository.findByEmployeeIdOrderByAssignedAtDesc(employeeId, pageable),
                licenseMapper::toAssignmentResponse
        );
    }

    private void enforceEmployeeReadAccess(UUID targetEmployeeId, UserPrincipal currentUser) {
        if (currentUser.hasPermission("EMPLOYEE_READ")) {
            return;
        }
        if (currentUser.getEmployeeId() != null && currentUser.getEmployeeId().equals(targetEmployeeId)) {
            return;
        }
        throw new ForbiddenException("You do not have permission to view this employee profile");
    }

    private void ensureEmployeeExists(UUID employeeId) {
        if (!employeeRepository.existsById(employeeId)) {
            throw new ResourceNotFoundException("Employee", employeeId);
        }
    }

    private Location resolveLocation(UUID locationId) {
        if (locationId == null) {
            return null;
        }
        return locationRepository.findById(locationId)
                .orElseThrow(() -> new ResourceNotFoundException("Location", locationId));
    }

    private Map<String, Object> employeeAuditSnapshot(Employee e) {
        Map<String, Object> snapshot = new HashMap<>();
        snapshot.put("employeeCode", e.getEmployeeCode());
        snapshot.put("fullName", e.getFullName());
        snapshot.put("workEmail", e.getWorkEmail());
        snapshot.put("jobTitle", e.getJobTitle());
        snapshot.put("department", e.getDepartment().getName());
        snapshot.put("employmentStatus", e.getEmploymentStatus().name());
        return snapshot;
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
