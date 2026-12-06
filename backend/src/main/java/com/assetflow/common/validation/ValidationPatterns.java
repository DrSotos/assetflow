package com.assetflow.common.validation;

/**
 * Shared validation constraints aligned with PostgreSQL column definitions.
 */
public final class ValidationPatterns {

    private ValidationPatterns() {
    }

    public static final String ASSET_TAG_REGEX = "^[A-Za-z0-9._-]{2,64}$";
    public static final String CODE_REGEX = "^[A-Za-z0-9_-]{2,50}$";
    public static final String PHONE_REGEX = "^[+0-9()\\s-]{5,40}$";
    public static final String USERNAME_REGEX = "^[a-zA-Z0-9._-]{3,100}$";
}
