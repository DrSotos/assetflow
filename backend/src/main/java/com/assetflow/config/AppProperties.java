package com.assetflow.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.util.List;

@Validated
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        @Valid JwtProperties jwt,
        @Valid SecurityProperties security,
        @Valid NotificationProperties notifications
) {
    public record JwtProperties(
            @NotBlank String secret,
            @Min(60_000) long accessExpirationMs,
            @Min(300_000) long refreshExpirationMs,
            @NotBlank String issuer
    ) {
    }

    public record SecurityProperties(
            @NotBlank String encryptionKey,
            @Valid CorsProperties cors
    ) {
    }

    public record CorsProperties(
            @NotEmpty List<String> allowedOrigins,
            @NotEmpty List<String> allowedMethods,
            @NotEmpty List<String> allowedHeaders,
            boolean allowCredentials,
            @Min(0) long maxAge
    ) {
    }

    public record NotificationProperties(
            @Min(1) int warrantyWarningDays,
            @Min(1) int licenseWarningDays,
            @Min(1) int lowSeatThreshold
    ) {
    }
}
