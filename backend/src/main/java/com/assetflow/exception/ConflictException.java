package com.assetflow.exception;

import org.springframework.http.HttpStatus;

public class ConflictException extends AssetFlowException {

    public ConflictException(String message) {
        super(HttpStatus.CONFLICT, ErrorCode.CONFLICT, message);
    }
}
