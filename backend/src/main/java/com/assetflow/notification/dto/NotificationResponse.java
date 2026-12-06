package com.assetflow.notification.dto;

import com.assetflow.notification.entity.NotificationType;

import java.time.Instant;
import java.util.UUID;

public record NotificationResponse(
        UUID id,
        String title,
        String message,
        NotificationType type,
        String relatedEntityType,
        UUID relatedEntityId,
        boolean read,
        Instant readAt,
        Instant createdAt
) {
}
