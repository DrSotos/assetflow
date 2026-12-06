package com.assetflow.exception;

import org.springframework.http.HttpStatus;

public class ForbiddenException extends AssetFlowException {

    public ForbiddenException(String message) {
        super(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, message);
    }
}
