package com.assetflow.assignment.dto;

import com.assetflow.asset.entity.AssetCondition;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record ReturnAssignmentRequest(
        LocalDate actualReturnDate,

        @NotNull(message = "Return condition is required")
        AssetCondition returnCondition,

        @Size(max = 2000)
        String returnNotes
) {
}
