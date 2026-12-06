package com.assetflow.audit.service;

import com.assetflow.audit.dto.AuditLogResponse;
import com.assetflow.audit.entity.AuditLog;
import com.assetflow.audit.repository.AuditLogRepository;
import com.assetflow.audit.repository.AuditLogSpecifications;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AuditLogService {

    private final AuditLogRepository auditLogRepository;

    @Transactional(readOnly = true)
    public PageResponse<AuditLogResponse> findAll(
            String actionType,
            String entityType,
            UUID actorUserId,
            String search,
            Instant from,
            Instant to,
            Pageable pageable
    ) {
        Page<AuditLog> page = auditLogRepository.findAll(
                AuditLogSpecifications.withFilters(actionType, entityType, actorUserId, search, from, to),
                pageable
        );
        return PageResponse.from(page, this::toResponse);
    }

    @Transactional(readOnly = true)
    public AuditLogResponse findById(UUID id) {
        AuditLog log = auditLogRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("AuditLog", id));
        return toResponse(log);
    }

    @Transactional
    public void record(
            UUID actorUserId,
            String actorUsername,
            String actionType,
            String entityType,
            UUID entityId,
            String description,
            Map<String, Object> oldValues,
            Map<String, Object> newValues,
            String ipAddress
    ) {
        saveEntry(actorUserId, actorUsername, actionType, entityType, entityId,
                description, oldValues, newValues, ipAddress);
    }

    /**
     * Persists security events (such as failed login attempts) in an independent
     * transaction so they remain durable even when the caller throws an exception.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordSecurityEvent(
            UUID actorUserId,
            String actorUsername,
            String actionType,
            String description,
            String ipAddress
    ) {
        saveEntry(actorUserId, actorUsername, actionType, "AUTH", actorUserId,
                description, null, null, ipAddress);
    }

    private void saveEntry(
            UUID actorUserId,
            String actorUsername,
            String actionType,
            String entityType,
            UUID entityId,
            String description,
            Map<String, Object> oldValues,
            Map<String, Object> newValues,
            String ipAddress
    ) {
        AuditLog entry = new AuditLog();
        entry.setActorUserId(actorUserId);
        entry.setActorUsername(actorUsername != null ? actorUsername : "SYSTEM");
        entry.setActionType(actionType);
        entry.setEntityType(entityType);
        entry.setEntityId(entityId);
        entry.setDescription(description);
        entry.setOldValues(oldValues);
        entry.setNewValues(newValues);
        entry.setIpAddress(ipAddress);
        auditLogRepository.save(entry);
    }

    private AuditLogResponse toResponse(AuditLog log) {
        return new AuditLogResponse(
                log.getId(),
                log.getActorUserId(),
                log.getActorUsername(),
                log.getActionType(),
                log.getEntityType(),
                log.getEntityId(),
                log.getDescription(),
                log.getOldValues(),
                log.getNewValues(),
                log.getIpAddress(),
                log.getCreatedAt()
        );
    }
}
