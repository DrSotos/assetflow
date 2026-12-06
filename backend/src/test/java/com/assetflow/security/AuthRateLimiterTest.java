package com.assetflow.security;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;

class AuthRateLimiterTest {

    @Test
    void shouldBlockAfterMaxAttemptsAndRecoverAfterWindow() {
        AtomicReference<Instant> current = new AtomicReference<>(Instant.parse("2026-01-01T10:00:00Z"));
        Clock mutableClock = new Clock() {
            @Override
            public ZoneId getZone() {
                return ZoneId.of("UTC");
            }

            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return current.get();
            }
        };

        AuthRateLimiter limiter = new AuthRateLimiter(mutableClock);

        for (int i = 0; i < 15; i++) {
            assertThat(limiter.tryAcquire("192.168.1.10")).isTrue();
        }
        assertThat(limiter.tryAcquire("192.168.1.10")).isFalse();
        assertThat(limiter.tryAcquire("192.168.1.11")).isTrue();

        current.set(current.get().plusSeconds(61));
        assertThat(limiter.tryAcquire("192.168.1.10")).isTrue();
    }
}
