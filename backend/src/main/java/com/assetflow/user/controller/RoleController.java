package com.assetflow.user.controller;

import com.assetflow.user.dto.PermissionResponse;
import com.assetflow.user.dto.RoleResponse;
import com.assetflow.user.service.UserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1")
@PreAuthorize("hasRole('SUPER_ADMIN')")
@RequiredArgsConstructor
@Tag(name = "Roles & Permissions", description = "RBAC roles and permission definitions")
public class RoleController {

    private final UserService userService;

    @GetMapping("/roles")
    @Operation(summary = "List all system roles with their assigned permissions")
    public ResponseEntity<List<RoleResponse>> listRoles() {
        return ResponseEntity.ok(userService.findAllRoles());
    }

    @GetMapping("/permissions")
    @Operation(summary = "List all available system permissions")
    public ResponseEntity<List<PermissionResponse>> listPermissions() {
        return ResponseEntity.ok(userService.findAllPermissions());
    }
}
