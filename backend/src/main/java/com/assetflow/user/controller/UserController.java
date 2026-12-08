package com.assetflow.user.controller;

import com.assetflow.common.dto.ApiMessageResponse;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.security.SecurityContextHelper;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.dto.AdminResetPasswordRequest;
import com.assetflow.user.dto.CreateUserRequest;
import com.assetflow.user.dto.UpdateUserRequest;
import com.assetflow.user.dto.UserResponse;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/users")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RequiredArgsConstructor
@Tag(name = "Users", description = "Administrative user account and role assignment management")
public class UserController {

    private final UserService userService;

    @GetMapping
    @Operation(summary = "List user accounts with optional search and role filters")
    public ResponseEntity<PageResponse<UserResponse>> listUsers(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean enabled,
            @RequestParam(required = false) RoleName role,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable
    ) {
        return ResponseEntity.ok(userService.findAll(search, enabled, role, pageable));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a user account by ID")
    public ResponseEntity<UserResponse> getUser(@PathVariable UUID id) {
        return ResponseEntity.ok(userService.findById(id));
    }

    @GetMapping("/linkable-employees")
    public PageResponse<UserService.EmployeeOption> listLinkableEmployees(
            @RequestParam(required = false) String search, @RequestParam(required = false) UUID userId,
            @PageableDefault(size = 20, sort = {"lastName", "firstName", "id"}) Pageable pageable
    ) {
        return userService.findLinkableEmployees(search, userId, pageable);
    }

    @PostMapping
    @Operation(summary = "Create a new user account")
    public ResponseEntity<UserResponse> createUser(
            @Valid @RequestBody CreateUserRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        UserResponse created = userService.create(request, actor, clientIp);
        URI location = ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}")
                .buildAndExpand(created.id())
                .toUri();
        return ResponseEntity.created(location).body(created);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Update user account details, status, and roles")
    public ResponseEntity<UserResponse> updateUser(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateUserRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        return ResponseEntity.ok(userService.update(id, request, actor, clientIp));
    }

    @PatchMapping("/{id}/password")
    @Operation(summary = "Reset a user's password as administrator")
    public ResponseEntity<ApiMessageResponse> resetPassword(
            @PathVariable UUID id,
            @Valid @RequestBody AdminResetPasswordRequest request,
            @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest httpRequest
    ) {
        String clientIp = SecurityContextHelper.extractClientIp(httpRequest);
        userService.resetPassword(id, request, actor, clientIp);
        return ResponseEntity.ok(ApiMessageResponse.of("User password reset successfully"));
    }
}
