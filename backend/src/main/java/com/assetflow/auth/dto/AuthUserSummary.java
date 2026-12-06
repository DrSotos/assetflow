package com.assetflow.auth.dto;

import com.assetflow.user.entity.RoleName;

import java.time.Instant;
import java.util.Set;
import java.util.UUID;

public record AuthUserSummary(
        UUID id,
        String username,
        String email,
        UUID employeeId,
        Set<RoleName> roles,
        Set<String> permissions,
        Instant lastLoginAt
) {
}
