package com.assetflow.license.controller;

import com.assetflow.common.dto.PageResponse;
import com.assetflow.license.dto.LicenseAllocateRequest;
import com.assetflow.license.dto.LicenseAssignmentResponse;
import com.assetflow.license.dto.LicenseEmployeeOption;
import com.assetflow.license.dto.LicenseRevokeRequest;
import com.assetflow.license.dto.SoftwareLicenseRequest;
import com.assetflow.license.dto.SoftwareLicenseResponse;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.LicenseType;
import com.assetflow.license.service.SoftwareLicenseService;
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
@RequestMapping("/api/v1/licenses")
@RequiredArgsConstructor
@Tag(name = "Software Licenses", description = "Software license inventory, seat allocation, and expiration tracking")
public class SoftwareLicenseController {

    private final SoftwareLicenseService licenseService;

    @GetMapping
    @PreAuthorize("hasAuthority('LICENSE_READ')")
    @Operation(summary = "List software licenses with search and status/type filters")
    public ResponseEntity<PageResponse<SoftwareLicenseResponse>> listLicenses(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) LicenseStatus status,
            @RequestParam(required = false) LicenseType licenseType,
            @RequestParam(defaultValue = "false") boolean available,
            @PageableDefault(size = 20, sort = "softwareName", direction = Sort.Direction.ASC) Pageable pageable
    ) {
        return ResponseEntity.ok(licenseService.findAll(search, status, licenseType, available, pageable));
    }

    @GetMapping("/expiring")
    @PreAuthorize("hasAuthority('LICENSE_READ')")
    @Operation(summary = "List active software licenses expiring within the specified days")
    public ResponseEntity<List<SoftwareLicenseResponse>> getExpiringLicenses(
            @RequestParam(defaultValue = "30") int days
    ) {
        return ResponseEntity.ok(licenseService.findExpiring(days));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('LICENSE_READ')")
    @Operation(summary = "Get software license details (license key decrypted only for authorized admins)")
    public ResponseEntity<SoftwareLicenseResponse> getLicense(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(licenseService.findById(id, currentUser));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('LICENSE_WRITE')")
    @Operation(summary = "Register a new software license")
    public ResponseEntity<SoftwareLicenseResponse> createLicense(
            @Valid @RequestBody SoftwareLicenseRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        SoftwareLicenseResponse created = licenseService.create(request, actor, clientIp);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('LICENSE_WRITE')")
    @Operation(summary = "Update software license details")
    public ResponseEntity<SoftwareLicenseResponse> updateLicense(
            @PathVariable UUID id,
            @Valid @RequestBody SoftwareLicenseRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(licenseService.update(id, request, actor, clientIp));
    }

    @PostMapping("/{id}/assign")
    @PreAuthorize("hasAuthority('LICENSE_ALLOCATE')")
    @Operation(summary = "Allocate a software license seat to an active employee")
    public ResponseEntity<LicenseAssignmentResponse> allocateSeat(
            @PathVariable UUID id,
            @Valid @RequestBody LicenseAllocateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(licenseService.assign(id, request, actor, clientIp));
    }

    @PostMapping("/{id}/revoke")
    @PreAuthorize("hasAuthority('LICENSE_ALLOCATE')")
    @Operation(summary = "Revoke an employee's software license seat")
    public ResponseEntity<LicenseAssignmentResponse> revokeSeat(
            @PathVariable UUID id,
            @Valid @RequestBody LicenseRevokeRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(licenseService.revoke(id, request, actor, clientIp));
    }

    @GetMapping("/{id}/assignments")
    @PreAuthorize("hasAuthority('LICENSE_READ')")
    @Operation(summary = "Get allocation history for a software license")
    public ResponseEntity<PageResponse<LicenseAssignmentResponse>> listLicenseAssignments(
            @PathVariable UUID id,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return ResponseEntity.ok(licenseService.findAssignments(id, pageable));
    }

    @GetMapping("/{id}/eligible-employees")
    @PreAuthorize("hasAuthority('LICENSE_ALLOCATE') and hasAuthority('EMPLOYEE_READ')")
    @Operation(summary = "List active employees without an active allocation for this license")
    public ResponseEntity<PageResponse<LicenseEmployeeOption>> listEligibleEmployees(
            @PathVariable UUID id,
            @RequestParam(required = false) String search,
            @PageableDefault(size = 20, sort = {"lastName", "firstName", "id"}) Pageable pageable
    ) {
        return ResponseEntity.ok(licenseService.findEligibleEmployees(id, search, pageable));
    }
}
