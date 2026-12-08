package com.assetflow.asset.controller;

import com.assetflow.asset.dto.AssetCreateRequest;
import com.assetflow.asset.dto.AssetResponse;
import com.assetflow.asset.dto.AssetStatusUpdateRequest;
import com.assetflow.asset.dto.AssetUpdateRequest;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.service.AssetService;
import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.maintenance.dto.MaintenanceResponse;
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
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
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
@RequestMapping("/api/v1/assets")
@RequiredArgsConstructor
@Tag(name = "Assets", description = "IT hardware and equipment inventory management")
public class AssetController {

    private final AssetService assetService;

    @GetMapping
    @PreAuthorize("hasAuthority('ASSET_READ')")
    @Operation(summary = "List assets with search, filters, sorting, and pagination")
    public ResponseEntity<PageResponse<AssetResponse>> listAssets(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) AssetStatus status,
            @RequestParam(required = false) AssetCondition condition,
            @RequestParam(required = false) UUID departmentId,
            @RequestParam(required = false) UUID locationId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(
                assetService.findAll(search, category, status, condition, departmentId, locationId, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ASSET_READ') or hasRole('EMPLOYEE')")
    @Operation(summary = "Get complete details of an asset")
    public ResponseEntity<AssetResponse> getAsset(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(assetService.findById(id, currentUser));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('ASSET_WRITE')")
    @Operation(summary = "Register a new IT asset")
    public ResponseEntity<AssetResponse> createAsset(
            @Valid @RequestBody AssetCreateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        AssetResponse created = assetService.create(request, actor, clientIp);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('ASSET_WRITE')")
    @Operation(summary = "Edit an existing IT asset")
    public ResponseEntity<AssetResponse> updateAsset(
            @PathVariable UUID id,
            @Valid @RequestBody AssetUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(assetService.update(id, request, actor, clientIp));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('ASSET_WRITE')")
    @Operation(summary = "Update asset lifecycle status (e.g., RETIRED, LOST, AVAILABLE)")
    public ResponseEntity<AssetResponse> updateStatus(
            @PathVariable UUID id,
            @Valid @RequestBody AssetStatusUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(assetService.updateStatus(id, request, actor, clientIp));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('ASSET_DELETE')")
    @Operation(summary = "Delete an unreferenced asset without history")
    public ResponseEntity<Void> deleteAsset(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        assetService.delete(id, actor, clientIp);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/{id}/assignments")
    @PreAuthorize("hasAuthority('ASSIGNMENT_READ')")
    @Operation(summary = "Get assignment history for an asset")
    public ResponseEntity<PageResponse<AssignmentResponse>> getAssetAssignments(
            @PathVariable UUID id,
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return ResponseEntity.ok(assetService.findAssignments(id, pageable));
    }

    @GetMapping("/{id}/maintenance")
    @PreAuthorize("hasAuthority('MAINTENANCE_READ')")
    @Operation(summary = "Get maintenance history for an asset")
    public ResponseEntity<PageResponse<MaintenanceResponse>> getAssetMaintenance(
            @PathVariable UUID id,
            @PageableDefault(size = 20) Pageable pageable,
            @AuthenticationPrincipal UserPrincipal actor
    ) {
        return ResponseEntity.ok(assetService.findMaintenanceHistory(id, pageable, actor));
    }

    @GetMapping("/export")
    @PreAuthorize("hasAuthority('ASSET_EXPORT')")
    @Operation(summary = "Export filtered asset records as CSV")
    public ResponseEntity<byte[]> exportAssets(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) AssetStatus status,
            @RequestParam(required = false) AssetCondition condition,
            @RequestParam(required = false) UUID departmentId,
            @RequestParam(required = false) UUID locationId
    ) {
        byte[] csv = assetService.exportCsv(search, category, status, condition, departmentId, locationId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=assets-export.csv")
                .contentType(MediaType.parseMediaType("text/csv"))
                .body(csv);
    }
}
