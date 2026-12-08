package com.assetflow.maintenance.controller;

import com.assetflow.common.dto.PageResponse;
import com.assetflow.maintenance.dto.CompleteMaintenanceRequest;
import com.assetflow.maintenance.dto.MaintenanceCreateRequest;
import com.assetflow.maintenance.dto.MaintenanceResponse;
import com.assetflow.maintenance.dto.MaintenanceStatusUpdateRequest;
import com.assetflow.maintenance.dto.MaintenanceUpdateRequest;
import com.assetflow.maintenance.entity.MaintenancePriority;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.service.MaintenanceService;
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
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/maintenance")
@RequiredArgsConstructor
@Tag(name = "Maintenance", description = "IT equipment repair requests and maintenance workflows")
public class MaintenanceController {

    private final MaintenanceService maintenanceService;

    @GetMapping
    @PreAuthorize("hasAuthority('MAINTENANCE_READ')")
    @Operation(summary = "List maintenance records with status, priority, asset, and technician filters")
    public ResponseEntity<PageResponse<MaintenanceResponse>> listMaintenance(
            @RequestParam(required = false) MaintenanceStatus status,
            @RequestParam(required = false) MaintenancePriority priority,
            @RequestParam(required = false) UUID assetId,
            @RequestParam(required = false) UUID technicianId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable,
            @AuthenticationPrincipal UserPrincipal actor
    ) {
        return ResponseEntity.ok(maintenanceService.findAll(status, priority, assetId,
                actor.hasPermission("MAINTENANCE_READ_ALL") ? technicianId : actor.getId(), pageable));
    }

    @GetMapping("/technicians")
    @PreAuthorize("hasAuthority('MAINTENANCE_ASSIGN')")
    public PageResponse<MaintenanceService.TechnicianOption> technicians(
            @RequestParam(defaultValue = "") String search, @PageableDefault(size = 20) Pageable pageable) {
        return maintenanceService.technicians(search, pageable);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('MAINTENANCE_READ')")
    @Operation(summary = "Get maintenance record by ID")
    public ResponseEntity<MaintenanceResponse> getMaintenance(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal actor) {
        return ResponseEntity.ok(maintenanceService.findById(id, actor));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('MAINTENANCE_WRITE')")
    @Operation(summary = "Report a maintenance issue and place asset in repair")
    public ResponseEntity<MaintenanceResponse> createMaintenance(
            @Valid @RequestBody MaintenanceCreateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        MaintenanceResponse created = maintenanceService.create(request, actor, clientIp);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('MAINTENANCE_ASSIGN')")
    @Operation(summary = "Update maintenance details, technician, and repair cost")
    public ResponseEntity<MaintenanceResponse> updateMaintenance(
            @PathVariable UUID id,
            @Valid @RequestBody MaintenanceUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(maintenanceService.update(id, request, actor, clientIp));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('MAINTENANCE_PROGRESS')")
    @Operation(summary = "Update maintenance status (e.g., IN_PROGRESS or CANCELLED)")
    public ResponseEntity<MaintenanceResponse> updateStatus(
            @PathVariable UUID id,
            @Valid @RequestBody MaintenanceStatusUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(maintenanceService.updateStatus(id, request, actor, clientIp));
    }

    @PostMapping("/{id}/complete")
    @PreAuthorize("hasAuthority('MAINTENANCE_PROGRESS')")
    @Operation(summary = "Complete maintenance and restore asset status according to post-repair condition")
    public ResponseEntity<MaintenanceResponse> completeMaintenance(
            @PathVariable UUID id,
            @Valid @RequestBody CompleteMaintenanceRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(maintenanceService.complete(id, request, actor, clientIp));
    }
}
