package com.assetflow.assignment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record ExtendAssignmentRequest(@NotNull LocalDate expectedReturnDate,
                                      @NotBlank @Size(max = 2000) String reason) {
}
