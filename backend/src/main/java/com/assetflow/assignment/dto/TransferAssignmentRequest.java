package com.assetflow.assignment.dto;

import com.assetflow.asset.entity.AssetCondition;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.UUID;

public record TransferAssignmentRequest(
        @NotNull(message = "Target employee ID is required")
        UUID targetEmployeeId,

        LocalDate transferDate,

        LocalDate expectedReturnDate,

        AssetCondition returnCondition,

        @Size(max = 2000)
        String returnNotes,

        @Size(max = 2000)
        String assignmentNotes
) {
}
