package com.assetflow.user.dto;

import com.assetflow.user.entity.RoleName;

import java.util.Set;
import java.util.UUID;

public record RoleResponse(
        UUID id,
        RoleName name,
        String description,
        Set<String> permissions
) {
}
