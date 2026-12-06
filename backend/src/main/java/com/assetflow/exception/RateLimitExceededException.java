package com.assetflow.exception;

import org.springframework.http.HttpStatus;

public class RateLimitExceededException extends AssetFlowException {

    public RateLimitExceededException(String message) {
        super(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.RATE_LIMIT_EXCEEDED, message);
    }
}
