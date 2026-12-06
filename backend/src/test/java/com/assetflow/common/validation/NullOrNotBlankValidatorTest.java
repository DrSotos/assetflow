package com.assetflow.common.validation;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class NullOrNotBlankValidatorTest {

    private final NullOrNotBlankValidator validator = new NullOrNotBlankValidator();

    @Test
    void shouldAcceptNull() {
        assertThat(validator.isValid(null, null)).isTrue();
    }

    @Test
    void shouldAcceptNonBlankString() {
        assertThat(validator.isValid("SN-12345", null)).isTrue();
    }

    @Test
    void shouldRejectEmptyOrWhitespaceString() {
        assertThat(validator.isValid("", null)).isFalse();
        assertThat(validator.isValid("   \t\n ", null)).isFalse();
    }
}
