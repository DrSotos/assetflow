package com.assetflow.exception;

import java.time.Instant;
import java.util.List;

public record ApiErrorResponse(
        Instant timestamp,
        int status,
        String error,
        ErrorCode code,
        String message,
        String path,
        List<FieldValidationError> fieldErrors
) {
    public ApiErrorResponse(
            int status,
            String error,
            ErrorCode code,
            String message,
            String path,
            List<FieldValidationError> fieldErrors
    ) {
        this(Instant.now(), status, error, code, message, path, fieldErrors);
    }

    public record FieldValidationError(
            String field,
            String message
    ) {
    }
}
