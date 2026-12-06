package com.assetflow.security;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory per-IP sliding-window rate limiter for authentication endpoints.
 */
@Component
public class AuthRateLimiter {

    private static final int MAX_ATTEMPTS = 15;
    private static final long WINDOW_SECONDS = 60L;
    private static final int MAX_TRACKED_KEYS = 10_000;

    private final Clock clock;
    private final Map<String, Deque<Instant>> attemptsByIp = new ConcurrentHashMap<>();

    public AuthRateLimiter() {
        this(Clock.systemUTC());
    }

    AuthRateLimiter(Clock clock) {
        this.clock = clock;
    }

    public boolean tryAcquire(String clientIp) {
        String key = (clientIp == null || clientIp.isBlank()) ? "unknown" : clientIp.trim();
        Instant now = clock.instant();
        Instant cutoff = now.minusSeconds(WINDOW_SECONDS);

        if (attemptsByIp.size() > MAX_TRACKED_KEYS) {
            evictExpiredEntries(cutoff);
        }

        Deque<Instant> timestamps = attemptsByIp.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(cutoff)) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= MAX_ATTEMPTS) {
                return false;
            }
            timestamps.addLast(now);
            return true;
        }
    }

    private void evictExpiredEntries(Instant cutoff) {
        attemptsByIp.entrySet().removeIf(entry -> {
            Deque<Instant> queue = entry.getValue();
            synchronized (queue) {
                while (!queue.isEmpty() && queue.peekFirst().isBefore(cutoff)) {
                    queue.pollFirst();
                }
                return queue.isEmpty();
            }
        });
    }
}
