package com.assetflow.assignment.dto;

import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.assignment.entity.AssignmentStatus;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public record AssignmentResponse(
        UUID id,
        UUID assetId,
        String assetTag,
        String assetName,
        String assetCategory,
        UUID employeeId,
        String employeeCode,
        String employeeName,
        String departmentName,
        UUID assignedByUserId,
        String assignedByUsername,
        UUID returnedByUserId,
        String returnedByUsername,
        LocalDate assignmentDate,
        LocalDate expectedReturnDate,
        LocalDate actualReturnDate,
        AssignmentStatus status,
        String assignmentNotes,
        AssetCondition returnCondition,
        String returnNotes,
        Instant createdAt,
        Instant updatedAt
) {
}
