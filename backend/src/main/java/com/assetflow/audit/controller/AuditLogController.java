package com.assetflow.audit.controller;

import com.assetflow.audit.dto.AuditLogResponse;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/audit-logs")
@PreAuthorize("hasAuthority('AUDIT_READ')")
@RequiredArgsConstructor
@Tag(name = "Audit Logs", description = "Immutable system audit trail (read-only for authorized administrators)")
public class AuditLogController {

    private final AuditLogService auditLogService;

    @GetMapping
    @Operation(summary = "Query immutable audit logs with filters")
    public ResponseEntity<PageResponse<AuditLogResponse>> listAuditLogs(
            @RequestParam(required = false) String actionType,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) UUID actorUserId,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Instant from,
            @RequestParam(required = false) Instant to,
            @PageableDefault(size = 25, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(auditLogService.findAll(actionType, entityType, actorUserId, search, from, to, pageable));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a single audit log entry by ID")
    public ResponseEntity<AuditLogResponse> getAuditLog(@PathVariable UUID id) {
        return ResponseEntity.ok(auditLogService.findById(id));
    }
}
