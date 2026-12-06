package com.assetflow.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public abstract class AssetFlowException extends RuntimeException {

    private final HttpStatus status;
    private final ErrorCode errorCode;

    protected AssetFlowException(HttpStatus status, ErrorCode errorCode, String message) {
        super(message);
        this.status = status;
        this.errorCode = errorCode;
    }
}
