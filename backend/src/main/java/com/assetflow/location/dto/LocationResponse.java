package com.assetflow.location.dto;

import java.time.Instant;
import java.util.UUID;

public record LocationResponse(
        UUID id,
        String name,
        String building,
        String floor,
        String officeAddress,
        String description,
        Instant createdAt,
        Instant updatedAt
) {
}
