package com.assetflow.employee.controller;

import com.assetflow.asset.dto.AssetResponse;
import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.employee.dto.EmployeeRequest;
import com.assetflow.employee.dto.EmployeeResponse;
import com.assetflow.employee.dto.EmployeeStatusUpdateRequest;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.entity.WorkforceView;
import com.assetflow.employee.service.EmployeeService;
import com.assetflow.exception.ForbiddenException;
import com.assetflow.license.dto.LicenseAssignmentResponse;
import com.assetflow.security.SecurityContextHelper;
import com.assetflow.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/employees")
@RequiredArgsConstructor
@Tag(name = "Employees", description = "Employee directory, status management, and assigned equipment")
public class EmployeeController {

    private final EmployeeService employeeService;

    @GetMapping
    @PreAuthorize("hasAuthority('EMPLOYEE_READ')")
    @Operation(summary = "List employees with search and department/status filters")
    public ResponseEntity<PageResponse<EmployeeResponse>> listEmployees(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) UUID departmentId,
            @RequestParam(required = false) EmploymentStatus status,
            @RequestParam(required = false) WorkforceView workforce,
            @RequestParam(defaultValue = "false") boolean assignable,
            @RequestParam(defaultValue = "false") boolean openOffboarding,
            @AuthenticationPrincipal UserPrincipal actor,
            @PageableDefault(size = 20, sort = "lastName", direction = Sort.Direction.ASC) Pageable pageable
    ) {
        if (openOffboarding && !actor.hasPermission("OFFBOARDING_MANAGE") && !actor.hasPermission("OFFBOARDING_QUEUE")) {
            throw new ForbiddenException("Offboarding access is required");
        }
        return ResponseEntity.ok(employeeService.findAll(search, departmentId,
                status != null || workforce == null ? WorkforceView.fromStatus(status) : workforce,
                assignable, openOffboarding, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('EMPLOYEE_READ') or hasRole('EMPLOYEE')")
    @Operation(summary = "Get employee profile by ID")
    public ResponseEntity<EmployeeResponse> getEmployee(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(employeeService.findById(id, currentUser));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('EMPLOYEE_WRITE')")
    @Operation(summary = "Create a new employee record")
    public ResponseEntity<EmployeeResponse> createEmployee(
            @Valid @RequestBody EmployeeRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        EmployeeResponse created = employeeService.create(request, actor, clientIp);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('EMPLOYEE_EDIT')")
    @Operation(summary = "Update employee details")
    public ResponseEntity<EmployeeResponse> updateEmployee(
            @PathVariable UUID id,
            @Valid @RequestBody EmployeeRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(employeeService.update(id, request, actor, clientIp));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('EMPLOYEE_LEAVE')")
    @Operation(summary = "Change employee leave status")
    public ResponseEntity<EmployeeResponse> updateStatus(
            @PathVariable UUID id,
            @Valid @RequestBody EmployeeStatusUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(employeeService.updateStatus(id, request, actor, clientIp));
    }

    @GetMapping("/{id}/assets")
    @PreAuthorize("hasAuthority('EMPLOYEE_READ') or hasRole('EMPLOYEE')")
    @Operation(summary = "List currently assigned assets for an employee")
    public ResponseEntity<List<AssetResponse>> getEmployeeAssets(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(employeeService.findAssignedAssets(id, currentUser));
    }

    @GetMapping("/{id}/assignments")
    @PreAuthorize("hasAuthority('ASSIGNMENT_READ') or hasRole('EMPLOYEE')")
    @Operation(summary = "Get assignment history for an employee")
    public ResponseEntity<PageResponse<AssignmentResponse>> getEmployeeAssignments(
            @PathVariable UUID id,
            @PageableDefault(size = 20) Pageable pageable,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(employeeService.findAssignments(id, pageable, currentUser));
    }

    @GetMapping("/{id}/licenses")
    @PreAuthorize("hasAuthority('LICENSE_READ') or hasRole('EMPLOYEE')")
    @Operation(summary = "Get software license allocations for an employee")
    public ResponseEntity<PageResponse<LicenseAssignmentResponse>> getEmployeeLicenses(
            @PathVariable UUID id,
            @PageableDefault(size = 20) Pageable pageable,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(employeeService.findLicenses(id, pageable, currentUser));
    }
}
