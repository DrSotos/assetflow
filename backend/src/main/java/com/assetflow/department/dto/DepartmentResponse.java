package com.assetflow.department.dto;

import java.time.Instant;
import java.util.UUID;

public record DepartmentResponse(
        UUID id,
        String code,
        String name,
        String description,
        UUID managerId,
        String managerName,
        long employeeCount,
        Instant createdAt,
        Instant updatedAt
) {
}
