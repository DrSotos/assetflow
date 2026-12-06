package com.assetflow.security;

import com.assetflow.exception.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Optional;
import java.util.UUID;

public final class SecurityContextHelper {

    private SecurityContextHelper() {
    }

    public static Optional<UserPrincipal> findCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal principal) {
            return Optional.of(principal);
        }
        return Optional.empty();
    }

    public static UserPrincipal getCurrentUser() {
        return findCurrentUser()
                .orElseThrow(() -> new UnauthorizedException("No authenticated user in security context"));
    }

    public static UUID getCurrentUserId() {
        return getCurrentUser().getId();
    }

    public static String extractClientIp(HttpServletRequest request) {
        // The server can resolve trusted proxy information before the request reaches this helper.
        return request == null ? null : request.getRemoteAddr();
    }
}
