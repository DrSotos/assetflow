package com.assetflow.employee.dto;

import com.assetflow.common.validation.NullOrNotBlank;
import com.assetflow.common.validation.ValidationPatterns;
import com.assetflow.employee.entity.EmploymentStatus;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.UUID;

public record EmployeeRequest(
        @NotBlank(message = "Employee code is required")
        @Pattern(regexp = ValidationPatterns.CODE_REGEX, message = "Employee code must be 2-50 alphanumeric, '_' or '-' characters")
        String employeeCode,

        @NotBlank(message = "First name is required")
        @Size(max = 100)
        String firstName,

        @NotBlank(message = "Last name is required")
        @Size(max = 100)
        String lastName,

        @NotBlank(message = "Work email is required")
        @Email(message = "Work email must be valid")
        @Size(max = 255)
        String workEmail,

        @NullOrNotBlank
        @Pattern(regexp = ValidationPatterns.PHONE_REGEX, message = "Phone number format is invalid")
        String phoneNumber,

        @NotBlank(message = "Job title is required")
        @Size(max = 120)
        String jobTitle,

        @NotNull(message = "Department ID is required")
        UUID departmentId,

        UUID officeLocationId,

        EmploymentStatus employmentStatus,

        @NotNull(message = "Hire date is required")
        LocalDate hireDate
) {
}
