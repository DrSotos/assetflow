package com.assetflow.auth.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LoginRequest(
        @NotBlank(message = "Username or email is required")
        @Size(max = 255)
        String usernameOrEmail,

        @NotBlank(message = "Password is required")
        @Size(max = 128)
        String password
) {
}
