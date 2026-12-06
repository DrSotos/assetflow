package com.assetflow.auth.controller;

import com.assetflow.auth.dto.AuthResponse;
import com.assetflow.auth.dto.AuthUserSummary;
import com.assetflow.auth.dto.ChangePasswordRequest;
import com.assetflow.auth.dto.LoginRequest;
import com.assetflow.auth.dto.RefreshTokenRequest;
import com.assetflow.auth.service.AuthenticationService;
import com.assetflow.common.dto.ApiMessageResponse;
import com.assetflow.security.SecurityContextHelper;
import com.assetflow.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "JWT login, token refresh, logout, and current user profile")
public class AuthController {

    private final AuthenticationService authenticationService;

    @PostMapping("/login")
    @Operation(summary = "Authenticate user and issue JWT access + refresh tokens")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(authenticationService.login(request, clientIp));
    }

    @PostMapping("/refresh")
    @Operation(summary = "Rotate refresh token and issue a new JWT access token")
    public ResponseEntity<AuthResponse> refresh(
            @Valid @RequestBody RefreshTokenRequest request,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(authenticationService.refresh(request, clientIp));
    }

    @PostMapping("/logout")
    @Operation(summary = "Revoke refresh token for the authenticated user")
    public ResponseEntity<ApiMessageResponse> logout(
            @Valid @RequestBody RefreshTokenRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        authenticationService.logout(request, currentUser, clientIp);
        return ResponseEntity.ok(ApiMessageResponse.of("Logged out successfully"));
    }

    @GetMapping("/me")
    @Operation(summary = "Get authenticated user profile, roles, and permissions")
    public ResponseEntity<AuthUserSummary> me(@AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(authenticationService.getCurrentUser(currentUser));
    }

    @PostMapping("/change-password")
    @Operation(summary = "Change password for the currently authenticated user")
    public ResponseEntity<ApiMessageResponse> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            @AuthenticationPrincipal UserPrincipal currentUser,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        authenticationService.changePassword(currentUser, request, clientIp);
        return ResponseEntity.ok(ApiMessageResponse.of("Password updated successfully"));
    }
}
