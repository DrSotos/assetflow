package com.assetflow.assignment.controller;

import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.assignment.dto.CreateAssignmentRequest;
import com.assetflow.assignment.dto.ExtendAssignmentRequest;
import com.assetflow.assignment.dto.ReturnAssignmentRequest;
import com.assetflow.assignment.dto.TransferAssignmentRequest;
import com.assetflow.assignment.service.AssignmentService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.security.SecurityContextHelper;
import com.assetflow.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/assignments")
@RequiredArgsConstructor
@Tag(name = "Assignments", description = "Asset assignment, return, transfer, and immutable assignment history")
public class AssignmentController {

    private final AssignmentService assignmentService;

    @GetMapping
    @PreAuthorize("hasAuthority('ASSIGNMENT_READ')")
    @Operation(summary = "List all asset assignments")
    public ResponseEntity<PageResponse<AssignmentResponse>> listAll(
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return ResponseEntity.ok(assignmentService.findAll(pageable));
    }

    @GetMapping("/active")
    @PreAuthorize("hasAuthority('ASSIGNMENT_READ')")
    @Operation(summary = "List active asset assignments")
    public ResponseEntity<PageResponse<AssignmentResponse>> listActive(
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return ResponseEntity.ok(assignmentService.findActive(pageable));
    }

    @GetMapping("/overdue")
    @PreAuthorize("hasAuthority('ASSIGNMENT_READ')")
    public PageResponse<AssignmentResponse> listOverdue(@PageableDefault(size = 20) Pageable pageable) {
        return assignmentService.findOverdue(pageable);
    }

    @PostMapping("/{id}/extend")
    @PreAuthorize("hasAuthority('EQUIPMENT_ASSIGN')")
    public AssignmentResponse extend(@PathVariable UUID id, @Valid @RequestBody ExtendAssignmentRequest request,
            @AuthenticationPrincipal UserPrincipal actor, HttpServletRequest http) {
        return assignmentService.extend(id, request, actor, SecurityContextHelper.extractClientIp(http));
    }

    @GetMapping("/history")
    @PreAuthorize("hasAuthority('ASSIGNMENT_READ')")
    @Operation(summary = "List historical (returned/cancelled) asset assignments")
    public ResponseEntity<PageResponse<AssignmentResponse>> listHistory(
            @PageableDefault(size = 20) Pageable pageable
    ) {
        return ResponseEntity.ok(assignmentService.findHistory(pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('ASSIGNMENT_READ')")
    @Operation(summary = "Get assignment details by ID")
    public ResponseEntity<AssignmentResponse> getAssignment(@PathVariable UUID id) {
        return ResponseEntity.ok(assignmentService.findById(id));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('EQUIPMENT_ASSIGN')")
    @Operation(summary = "Assign an available asset to an active employee")
    public ResponseEntity<AssignmentResponse> createAssignment(
            @Valid @RequestBody CreateAssignmentRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        AssignmentResponse created = assignmentService.assign(request, actor, clientIp);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PostMapping("/{id}/return")
    @PreAuthorize("hasAuthority('EQUIPMENT_ASSIGN')")
    @Operation(summary = "Return an assigned asset and record return condition")
    public ResponseEntity<AssignmentResponse> returnAsset(
            @PathVariable UUID id,
            @Valid @RequestBody ReturnAssignmentRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(assignmentService.returnAsset(id, request, actor, clientIp));
    }

    @PostMapping("/{id}/transfer")
    @PreAuthorize("hasAuthority('EQUIPMENT_ASSIGN')")
    @Operation(summary = "Transfer an asset from one employee to another while preserving history")
    public ResponseEntity<AssignmentResponse> transferAsset(
            @PathVariable UUID id,
            @Valid @RequestBody TransferAssignmentRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(assignmentService.transferAsset(id, request, actor, clientIp));
    }
}
