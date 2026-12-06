package com.assetflow.user.dto;

import com.assetflow.user.entity.RoleName;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.Set;
import java.util.UUID;

public record UpdateUserRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        @Size(max = 255)
        String email,

        UUID employeeId,

        @NotNull(message = "Enabled flag is required")
        Boolean enabled,

        @NotNull(message = "Locked flag is required")
        Boolean locked,

        @NotEmpty(message = "At least one role is required")
        Set<RoleName> roles
) {
}
