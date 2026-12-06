package com.assetflow.employee.dto;

import com.assetflow.employee.entity.EmploymentStatus;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record EmployeeResponse(
        UUID id,
        String employeeCode,
        String firstName,
        String lastName,
        String fullName,
        String workEmail,
        String phoneNumber,
        String jobTitle,
        UUID departmentId,
        String departmentName,
        UUID officeLocationId,
        String officeLocationName,
        EmploymentStatus employmentStatus,
        LocalDate hireDate,
        LocalDate terminatedAt,
        long assignedAssetCount,
        Instant createdAt,
        Instant updatedAt
) {
}
