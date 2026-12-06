package com.assetflow.exception;

import org.springframework.http.HttpStatus;

public class UnauthorizedException extends AssetFlowException {

    public UnauthorizedException(String message) {
        super(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHORIZED, message);
    }
}
