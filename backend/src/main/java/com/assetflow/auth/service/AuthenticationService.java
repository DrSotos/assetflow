package com.assetflow.auth.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.auth.dto.AuthResponse;
import com.assetflow.auth.dto.AuthUserSummary;
import com.assetflow.auth.dto.ChangePasswordRequest;
import com.assetflow.auth.dto.LoginRequest;
import com.assetflow.auth.dto.RefreshTokenRequest;
import com.assetflow.auth.entity.RefreshToken;
import com.assetflow.auth.repository.RefreshTokenRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.RateLimitExceededException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.exception.UnauthorizedException;
import com.assetflow.security.AuthRateLimiter;
import com.assetflow.security.JwtService;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import com.assetflow.employee.service.DepartureAccess;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthenticationService {

    private final AuthenticationManager authenticationManager;
    private final UserRepository userRepository;
    private final DepartureAccess departureAccess;
    private final RefreshTokenRepository refreshTokenRepository;
    private final JwtService jwtService;
    private final PasswordEncoder passwordEncoder;
    private final AuthRateLimiter authRateLimiter;
    private final AuditLogService auditLogService;

    @Transactional
    public AuthResponse login(LoginRequest request, String clientIp) {
        enforceRateLimit(clientIp);
        String identifier = request.usernameOrEmail().trim();

        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(identifier, request.password())
            );
        } catch (DisabledException ex) {
            auditLogService.recordSecurityEvent(null, identifier, "AUTH_LOGIN_FAILED",
                    "Login rejected: account disabled", clientIp);
            throw new UnauthorizedException("Account is disabled");
        } catch (LockedException ex) {
            auditLogService.recordSecurityEvent(null, identifier, "AUTH_LOGIN_FAILED",
                    "Login rejected: account locked", clientIp);
            throw new UnauthorizedException("Account is locked");
        } catch (AuthenticationException ex) {
            auditLogService.recordSecurityEvent(null, identifier, "AUTH_LOGIN_FAILED",
                    "Login rejected: invalid credentials", clientIp);
            throw new UnauthorizedException("Invalid username/email or password");
        }

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        User user = userRepository.findWithRolesAndPermissionsById(principal.getId())
                .orElseThrow(() -> new UnauthorizedException("User account not found"));

        Instant now = Instant.now();
        user.setLastLoginAt(now);
        userRepository.save(user);

        String rawRefreshToken = issueAndPersistRefreshToken(user, now);
        String accessToken = jwtService.generateAccessToken(principal);

        auditLogService.record(
                user.getId(),
                user.getUsername(),
                "AUTH_LOGIN_SUCCESS",
                "AUTH",
                user.getId(),
                "User signed in successfully",
                null,
                null,
                clientIp
        );

        return AuthResponse.bearer(
                accessToken,
                rawRefreshToken,
                jwtService.getAccessExpirationSeconds(),
                toSummary(principal, now)
        );
    }

    // Persist token revocation even when the refresh is rejected.
    @Transactional(noRollbackFor = UnauthorizedException.class)
    public AuthResponse refresh(RefreshTokenRequest request, String clientIp) {
        enforceRateLimit(clientIp);
        String tokenHash = jwtService.hashRefreshToken(request.refreshToken().trim());
        RefreshToken storedToken = refreshTokenRepository.findByTokenHash(tokenHash)
                .orElseThrow(() -> new UnauthorizedException("Invalid refresh token"));

        Instant now = Instant.now();
        User user = storedToken.getUser();

        if (storedToken.isRevoked()) {
            // Revoke all active tokens for the user on refresh token reuse detection.
            var userId = user.getId();
            String username = user.getUsername();
            refreshTokenRepository.revokeAllActiveByUserId(userId, now);
            auditLogService.recordSecurityEvent(userId, username,
                    "AUTH_REFRESH_TOKEN_REUSE_DETECTED",
                    "Revoked all active sessions due to refresh token reuse", clientIp);
            throw new UnauthorizedException("Refresh token has been revoked");
        }

        if (!storedToken.getExpiresAt().isAfter(now)) {
            storedToken.setRevoked(true);
            storedToken.setRevokedAt(now);
            refreshTokenRepository.save(storedToken);
            throw new UnauthorizedException("Refresh token has expired");
        }

        if (!user.isEnabled() || user.isLocked() || departureAccess.isDue(user.getEmployeeId())) {
            refreshTokenRepository.revokeAllActiveByUserId(user.getId(), now);
            throw new UnauthorizedException("User account is disabled or locked");
        }

        storedToken.setRevoked(true);
        storedToken.setRevokedAt(now);
        refreshTokenRepository.save(storedToken);

        UserPrincipal principal = UserPrincipal.from(user);
        String newRefreshToken = issueAndPersistRefreshToken(user, now);
        String newAccessToken = jwtService.generateAccessToken(principal);

        return AuthResponse.bearer(
                newAccessToken,
                newRefreshToken,
                jwtService.getAccessExpirationSeconds(),
                toSummary(principal, user.getLastLoginAt())
        );
    }

    @Transactional
    public void logout(RefreshTokenRequest request, UserPrincipal currentUser, String clientIp) {
        String tokenHash = jwtService.hashRefreshToken(request.refreshToken().trim());
        Instant now = Instant.now();

        refreshTokenRepository.findByTokenHash(tokenHash).ifPresent(token -> {
            if (token.getUser().getId().equals(currentUser.getId()) && !token.isRevoked()) {
                token.setRevoked(true);
                token.setRevokedAt(now);
                refreshTokenRepository.save(token);
            }
        });

        auditLogService.record(
                currentUser.getId(),
                currentUser.getUsername(),
                "AUTH_LOGOUT",
                "AUTH",
                currentUser.getId(),
                "User signed out",
                null,
                null,
                clientIp
        );
    }

    @Transactional(readOnly = true)
    public AuthUserSummary getCurrentUser(UserPrincipal currentUser) {
        User user = userRepository.findWithRolesAndPermissionsById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User", currentUser.getId()));
        UserPrincipal freshPrincipal = UserPrincipal.from(user);
        return toSummary(freshPrincipal, user.getLastLoginAt());
    }

    @Transactional
    public void changePassword(UserPrincipal currentUser, ChangePasswordRequest request, String clientIp) {
        User user = userRepository.findById(currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User", currentUser.getId()));

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BusinessRuleException("Current password is incorrect");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new BusinessRuleException("New password must differ from current password");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokenRepository.revokeAllActiveByUserId(user.getId(), Instant.now());

        auditLogService.record(
                user.getId(),
                user.getUsername(),
                "AUTH_PASSWORD_CHANGED",
                "USER",
                user.getId(),
                "User changed own password and active sessions were revoked",
                null,
                null,
                clientIp
        );
    }

    private String issueAndPersistRefreshToken(User user, Instant now) {
        String rawToken = jwtService.generateOpaqueRefreshToken();
        RefreshToken refreshToken = new RefreshToken();
        refreshToken.setUser(user);
        refreshToken.setTokenHash(jwtService.hashRefreshToken(rawToken));
        refreshToken.setExpiresAt(now.plusMillis(jwtService.getRefreshExpirationMs()));
        refreshToken.setRevoked(false);
        refreshTokenRepository.save(refreshToken);
        return rawToken;
    }

    private void enforceRateLimit(String clientIp) {
        if (!authRateLimiter.tryAcquire(clientIp)) {
            throw new RateLimitExceededException("Too many authentication attempts. Please try again later.");
        }
    }

    private AuthUserSummary toSummary(UserPrincipal principal, Instant lastLoginAt) {
        return new AuthUserSummary(
                principal.getId(),
                principal.getUsername(),
                principal.getEmail(),
                principal.getEmployeeId(),
                principal.getRoles(),
                principal.getPermissions(),
                lastLoginAt
        );
    }
}
