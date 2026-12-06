package com.assetflow.assignment.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.UUID;

public record CreateAssignmentRequest(
        @NotNull(message = "Asset ID is required")
        UUID assetId,

        @NotNull(message = "Employee ID is required")
        UUID employeeId,

        LocalDate assignmentDate,

        LocalDate expectedReturnDate,

        @Size(max = 2000)
        String assignmentNotes
) {
}
