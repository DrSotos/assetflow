package com.assetflow.audit.dto;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record AuditLogResponse(
        UUID id,
        UUID actorUserId,
        String actorUsername,
        String actionType,
        String entityType,
        UUID entityId,
        String description,
        Map<String, Object> oldValues,
        Map<String, Object> newValues,
        String ipAddress,
        Instant createdAt
) {
}
