package com.assetflow.location.dto;

import com.assetflow.common.validation.NullOrNotBlank;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record LocationRequest(
        @NotBlank(message = "Location name is required")
        @Size(max = 150)
        String name,

        @NullOrNotBlank
        @Size(max = 100)
        String building,

        @NullOrNotBlank
        @Size(max = 50)
        String floor,

        @NullOrNotBlank
        @Size(max = 255)
        String officeAddress,

        @Size(max = 2000)
        String description
) {
}
