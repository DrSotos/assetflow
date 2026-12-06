package com.assetflow.user.dto;

import com.assetflow.user.entity.RoleName;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

public record UserResponse(
        UUID id,
        String username,
        String email,
        UUID employeeId,
        boolean enabled,
        boolean locked,
        Instant lastLoginAt,
        Set<RoleName> roles,
        Instant createdAt,
        Instant updatedAt
) {
}
