package com.assetflow.auth.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.auth.dto.AuthResponse;
import com.assetflow.auth.dto.LoginRequest;
import com.assetflow.auth.dto.RefreshTokenRequest;
import com.assetflow.auth.entity.RefreshToken;
import com.assetflow.auth.repository.RefreshTokenRepository;
import com.assetflow.exception.RateLimitExceededException;
import com.assetflow.exception.UnauthorizedException;
import com.assetflow.security.AuthRateLimiter;
import com.assetflow.security.JwtService;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthenticationServiceTest {

    @Mock
    private AuthenticationManager authenticationManager;
    @Mock
    private UserRepository userRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private JwtService jwtService;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private AuthRateLimiter authRateLimiter;
    @Mock
    private AuditLogService auditLogService;

    @InjectMocks
    private AuthenticationService authenticationService;

    private User user;
    private UserPrincipal principal;

    @BeforeEach
    void setUp() {
        Role role = new Role();
        role.setId(UUID.randomUUID());
        role.setName(RoleName.IT_ADMIN);

        user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername("it.admin");
        user.setEmail("it.admin@assetflow.local");
        user.setPasswordHash("encoded");
        user.setEnabled(true);
        user.setLocked(false);
        user.setRoles(Set.of(role));
        principal = UserPrincipal.from(user);
    }

    @Test
    void shouldLoginSuccessfullyAndIssueTokens() {
        when(authRateLimiter.tryAcquire("127.0.0.1")).thenReturn(true);
        when(authenticationManager.authenticate(any()))
                .thenReturn(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        when(userRepository.findWithRolesAndPermissionsById(user.getId())).thenReturn(Optional.of(user));
        when(jwtService.generateOpaqueRefreshToken()).thenReturn("raw-refresh-token");
        when(jwtService.hashRefreshToken("raw-refresh-token")).thenReturn("hashed-refresh");
        when(jwtService.getRefreshExpirationMs()).thenReturn(604_800_000L);
        when(jwtService.generateAccessToken(principal)).thenReturn("jwt-access-token");
        when(jwtService.getAccessExpirationSeconds()).thenReturn(900L);

        AuthResponse response = authenticationService.login(new LoginRequest("it.admin", "Secret123!"), "127.0.0.1");

        assertThat(response.accessToken()).isEqualTo("jwt-access-token");
        assertThat(response.refreshToken()).isEqualTo("raw-refresh-token");
        assertThat(response.tokenType()).isEqualTo("Bearer");
        verify(refreshTokenRepository).save(any(RefreshToken.class));
        verify(auditLogService).record(eq(user.getId()), eq("it.admin"), eq("AUTH_LOGIN_SUCCESS"),
                eq("AUTH"), eq(user.getId()), any(), any(), any(), eq("127.0.0.1"));
    }

    @Test
    void shouldRecordSecurityEventWhenCredentialsAreInvalid() {
        when(authRateLimiter.tryAcquire("127.0.0.1")).thenReturn(true);
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("Bad credentials"));

        assertThatThrownBy(() -> authenticationService.login(new LoginRequest("it.admin", "wrong"), "127.0.0.1"))
                .isInstanceOf(UnauthorizedException.class);

        verify(auditLogService).recordSecurityEvent(eq(null), eq("it.admin"), eq("AUTH_LOGIN_FAILED"), any(), eq("127.0.0.1"));
    }

    @Test
    void shouldRejectLoginWhenRateLimitExceeded() {
        when(authRateLimiter.tryAcquire("127.0.0.1")).thenReturn(false);

        assertThatThrownBy(() -> authenticationService.login(new LoginRequest("it.admin", "Secret123!"), "127.0.0.1"))
                .isInstanceOf(RateLimitExceededException.class);
    }

    @Test
    void shouldRevokeAllTokensWhenRevokedRefreshTokenIsReused() {
        RefreshToken reused = new RefreshToken();
        reused.setUser(user);
        reused.setRevoked(true);
        reused.setExpiresAt(Instant.now().plusSeconds(3600));

        when(authRateLimiter.tryAcquire("127.0.0.1")).thenReturn(true);
        when(jwtService.hashRefreshToken("reused-token")).thenReturn("hash");
        when(refreshTokenRepository.findByTokenHash("hash")).thenReturn(Optional.of(reused));

        assertThatThrownBy(() -> authenticationService.refresh(new RefreshTokenRequest("reused-token"), "127.0.0.1"))
                .isInstanceOf(UnauthorizedException.class);

        verify(refreshTokenRepository).revokeAllActiveByUserId(eq(user.getId()), any(Instant.class));
        verify(auditLogService).recordSecurityEvent(eq(user.getId()), eq("it.admin"),
                eq("AUTH_REFRESH_TOKEN_REUSE_DETECTED"), any(), eq("127.0.0.1"));
    }
}
