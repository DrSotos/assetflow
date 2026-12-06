package com.assetflow.department.dto;

import com.assetflow.common.validation.ValidationPatterns;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

public record DepartmentRequest(
        @NotBlank(message = "Department code is required")
        @Pattern(regexp = ValidationPatterns.CODE_REGEX, message = "Department code must be 2-50 alphanumeric, '_' or '-' characters")
        String code,

        @NotBlank(message = "Department name is required")
        @Size(max = 120)
        String name,

        @Size(max = 2000)
        String description,

        UUID managerId
) {
}
