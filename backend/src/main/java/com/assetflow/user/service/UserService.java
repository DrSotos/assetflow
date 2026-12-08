package com.assetflow.user.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.auth.repository.RefreshTokenRepository;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.employee.repository.EmployeeSpecifications;
import com.assetflow.employee.service.DepartureAccess;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.dto.AdminResetPasswordRequest;
import com.assetflow.user.dto.CreateUserRequest;
import com.assetflow.user.dto.PermissionResponse;
import com.assetflow.user.dto.RoleResponse;
import com.assetflow.user.dto.UpdateUserRequest;
import com.assetflow.user.dto.UserResponse;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.mapper.UserMapper;
import com.assetflow.user.repository.PermissionRepository;
import com.assetflow.user.repository.RoleRepository;
import com.assetflow.user.repository.UserRepository;
import com.assetflow.user.repository.UserSpecifications;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class UserService {
    public record EmployeeOption(UUID id, String label) {}

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final EmployeeRepository employeeRepository;
    private final DepartureAccess departureAccess;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserMapper userMapper;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public PageResponse<UserResponse> findAll(String search, Boolean enabled, RoleName role, Pageable pageable) {
        Page<User> page = userRepository.findAll(UserSpecifications.withFilters(search, enabled, role), pageable);
        return PageResponse.from(page, userMapper::toResponse);
    }

    @Transactional(readOnly = true)
    public UserResponse findById(UUID id) {
        User user = userRepository.findWithRolesAndPermissionsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));
        return userMapper.toResponse(user);
    }

    @Transactional(readOnly = true)
    public PageResponse<EmployeeOption> findLinkableEmployees(String search, UUID currentUserId, Pageable pageable) {
        var filters = EmployeeSpecifications.withFilters(search, null, null).and((employee, query, cb) -> {
            var links = query.subquery(UUID.class);
            var user = links.from(User.class);
            var elsewhere = currentUserId == null ? cb.conjunction() : cb.notEqual(user.get("id"), currentUserId);
            links.select(user.get("id")).where(cb.equal(user.get("employeeId"), employee.get("id")), elsewhere);
            return cb.not(cb.exists(links));
        });
        return PageResponse.from(employeeRepository.findAll(filters, pageable),
                e -> new EmployeeOption(e.getId(), e.getFullName() + " · " + e.getEmployeeCode()));
    }

    @Transactional
    public UserResponse create(CreateUserRequest request, UserPrincipal actor, String clientIp) {
        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);

        if (userRepository.existsByUsernameIgnoreCase(normalizedUsername)) {
            throw new ConflictException("Username is already in use: " + normalizedUsername);
        }
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("Email is already in use: " + normalizedEmail);
        }
        if (request.employeeId() != null) {
            lockLinkedEmployee(request.employeeId());
            if (userRepository.existsByEmployeeId(request.employeeId())) {
                throw new ConflictException("Employee is already linked to another user account");
            }
        }

        departureAccess.requireEligible(request.employeeId());
        Set<Role> resolvedRoles = resolveRoles(request.roles());

        User user = new User();
        user.setUsername(normalizedUsername);
        user.setEmail(normalizedEmail);
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        user.setEmployeeId(request.employeeId());
        user.setEnabled(request.enabled() == null || request.enabled());
        user.setLocked(false);
        user.setRoles(resolvedRoles);

        User saved = userRepository.save(user);

        auditLogService.record(
                actor.getId(),
                actor.getUsername(),
                "USER_CREATED",
                "USER",
                saved.getId(),
                "Created user account " + saved.getUsername(),
                null,
                userAuditSnapshot(saved),
                clientIp
        );

        return userMapper.toResponse(saved);
    }

    @Transactional
    public UserResponse update(UUID id, UpdateUserRequest request, UserPrincipal actor, String clientIp) {
        User user = userRepository.findWithRolesAndPermissionsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));

        String normalizedEmail = request.email().trim().toLowerCase(Locale.ROOT);
        if (!user.getEmail().equalsIgnoreCase(normalizedEmail)
                && userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("Email is already in use: " + normalizedEmail);
        }
        Stream.of(user.getEmployeeId(), request.employeeId()).filter(Objects::nonNull)
                .distinct().sorted().forEach(this::lockLinkedEmployee);
        if (request.employeeId() != null && !request.employeeId().equals(user.getEmployeeId())
                && userRepository.existsByEmployeeId(request.employeeId())) {
            throw new ConflictException("Employee is already linked to another user account");
        }

        if (actor.getId().equals(id)) {
            if (!request.enabled() || request.locked()) {
                throw new BusinessRuleException("Administrators cannot disable or lock their own account");
            }
            if (!request.roles().contains(RoleName.SUPER_ADMIN)) {
                throw new BusinessRuleException("Administrators cannot remove SUPER_ADMIN from their own account");
            }
        }

        if (!Objects.equals(request.employeeId(), user.getEmployeeId()) || request.enabled()) {
            departureAccess.requireEligible(user.getEmployeeId());
            departureAccess.requireEligible(request.employeeId());
        }
        Map<String, Object> oldSnapshot = userAuditSnapshot(user);
        Set<Role> resolvedRoles = resolveRoles(request.roles());

        user.setEmail(normalizedEmail);
        user.setEmployeeId(request.employeeId());
        user.setEnabled(request.enabled());
        user.setLocked(request.locked());
        user.getRoles().clear();
        user.getRoles().addAll(resolvedRoles);

        User saved = userRepository.save(user);

        if (!saved.isEnabled() || saved.isLocked()) {
            refreshTokenRepository.revokeAllActiveByUserId(saved.getId(), Instant.now());
        }

        auditLogService.record(
                actor.getId(),
                actor.getUsername(),
                "USER_UPDATED",
                "USER",
                saved.getId(),
                "Updated user account " + saved.getUsername(),
                oldSnapshot,
                userAuditSnapshot(saved),
                clientIp
        );

        return userMapper.toResponse(saved);
    }

    @Transactional
    public void resetPassword(UUID id, AdminResetPasswordRequest request, UserPrincipal actor, String clientIp) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        refreshTokenRepository.revokeAllActiveByUserId(user.getId(), Instant.now());

        auditLogService.record(
                actor.getId(),
                actor.getUsername(),
                "USER_PASSWORD_RESET",
                "USER",
                user.getId(),
                "Administrator reset password for user " + user.getUsername(),
                null,
                null,
                clientIp
        );
    }

    @Transactional(readOnly = true)
    public List<RoleResponse> findAllRoles() {
        return roleRepository.findAllByOrderByNameAsc().stream()
                .map(userMapper::toRoleResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PermissionResponse> findAllPermissions() {
        return permissionRepository.findAllByOrderByCodeAsc().stream()
                .map(userMapper::toPermissionResponse)
                .toList();
    }

    private Set<Role> resolveRoles(Set<RoleName> roleNames) {
        Set<Role> roles = roleRepository.findWithPermissionsByNameIn(roleNames);
        if (roles.size() != roleNames.size()) {
            throw new ResourceNotFoundException("One or more specified roles could not be found");
        }
        return roles;
    }

    private void lockLinkedEmployee(UUID employeeId) {
        employeeRepository.findByIdForUpdate(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException("Employee", employeeId));
    }

    private Map<String, Object> userAuditSnapshot(User user) {
        Map<String, Object> snapshot = new HashMap<>();
        snapshot.put("username", user.getUsername());
        snapshot.put("email", user.getEmail());
        snapshot.put("employeeId", user.getEmployeeId());
        snapshot.put("enabled", user.isEnabled());
        snapshot.put("locked", user.isLocked());
        snapshot.put("roles", user.getRoles().stream().map(r -> r.getName().name()).sorted().toList());
        return snapshot;
    }
}
