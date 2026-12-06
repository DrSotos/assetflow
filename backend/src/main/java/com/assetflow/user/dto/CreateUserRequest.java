package com.assetflow.user.dto;

import com.assetflow.common.validation.ValidationPatterns;
import com.assetflow.user.entity.RoleName;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.Set;
import java.util.UUID;

public record CreateUserRequest(
        @NotBlank(message = "Username is required")
        @Pattern(regexp = ValidationPatterns.USERNAME_REGEX,
                message = "Username must be 3-100 characters using letters, numbers, dots, underscores, or hyphens")
        String username,

        @NotBlank(message = "Email is required")
        @Email(message = "Email must be valid")
        @Size(max = 255)
        String email,

        @NotBlank(message = "Password is required")
        @Size(min = 8, max = 128, message = "Password must be between 8 and 128 characters")
        String password,

        UUID employeeId,

        @NotEmpty(message = "At least one role is required")
        Set<RoleName> roles,

        Boolean enabled
) {
}
