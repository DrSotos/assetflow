package com.assetflow.user.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.auth.repository.RefreshTokenRepository;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.dto.CreateUserRequest;
import com.assetflow.user.dto.UpdateUserRequest;
import com.assetflow.user.dto.UserResponse;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.mapper.UserMapper;
import com.assetflow.user.repository.PermissionRepository;
import com.assetflow.user.repository.RoleRepository;
import com.assetflow.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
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
class UserServiceTest {

    @Mock
    private UserRepository userRepository;
    @Mock
    private RoleRepository roleRepository;
    @Mock
    private PermissionRepository permissionRepository;
    @Mock
    private RefreshTokenRepository refreshTokenRepository;
    @Mock
    private PasswordEncoder passwordEncoder;
    @Mock
    private UserMapper userMapper;
    @Mock
    private AuditLogService auditLogService;

    @Mock
    private com.assetflow.employee.service.DepartureAccess departureAccess;

    @InjectMocks
    private UserService userService;

    private User adminUser;
    private UserPrincipal adminPrincipal;
    private Role superAdminRole;
    private Role itAdminRole;

    @BeforeEach
    void setUp() {
        superAdminRole = new Role();
        superAdminRole.setId(UUID.randomUUID());
        superAdminRole.setName(RoleName.SUPER_ADMIN);

        itAdminRole = new Role();
        itAdminRole.setId(UUID.randomUUID());
        itAdminRole.setName(RoleName.IT_ADMIN);

        adminUser = new User();
        adminUser.setId(UUID.randomUUID());
        adminUser.setUsername("admin");
        adminUser.setEmail("admin@assetflow.local");
        adminUser.setPasswordHash("hashed");
        adminUser.setEnabled(true);
        adminUser.setLocked(false);
        adminUser.setRoles(Set.of(superAdminRole));
        adminPrincipal = UserPrincipal.from(adminUser);
    }

    @Test
    void shouldCreateUserWithNormalizedIdentifiersAndAuditEntry() {
        CreateUserRequest request = new CreateUserRequest(
                " New.User ",
                "New.User@AssetFlow.local ",
                "StrongPass123!",
                null,
                Set.of(RoleName.IT_ADMIN),
                true
        );

        when(userRepository.existsByUsernameIgnoreCase("new.user")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase("new.user@assetflow.local")).thenReturn(false);
        when(roleRepository.findWithPermissionsByNameIn(Set.of(RoleName.IT_ADMIN))).thenReturn(Set.of(itAdminRole));
        when(passwordEncoder.encode("StrongPass123!")).thenReturn("bcrypt-hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            u.setId(UUID.randomUUID());
            return u;
        });
        when(userMapper.toResponse(any(User.class))).thenAnswer(inv -> {
            User u = inv.getArgument(0);
            return new UserResponse(u.getId(), u.getUsername(), u.getEmail(), u.getEmployeeId(),
                    u.isEnabled(), u.isLocked(), u.getLastLoginAt(), Set.of(RoleName.IT_ADMIN),
                    Instant.now(), Instant.now());
        });

        UserResponse response = userService.create(request, adminPrincipal, "10.0.0.1");

        assertThat(response.username()).isEqualTo("new.user");
        assertThat(response.email()).isEqualTo("new.user@assetflow.local");
        verify(auditLogService).record(eq(adminUser.getId()), eq("admin"), eq("USER_CREATED"),
                eq("USER"), eq(response.id()), any(), any(), any(), eq("10.0.0.1"));
    }

    @Test
    void shouldRejectDuplicateUsername() {
        CreateUserRequest request = new CreateUserRequest(
                "admin", "other@assetflow.local", "StrongPass123!", null, Set.of(RoleName.EMPLOYEE), true);

        when(userRepository.existsByUsernameIgnoreCase("admin")).thenReturn(true);

        assertThatThrownBy(() -> userService.create(request, adminPrincipal, "10.0.0.1"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void shouldPreventAdminFromDisablingOwnAccount() {
        UpdateUserRequest request = new UpdateUserRequest(
                "admin@assetflow.local", null, false, false, Set.of(RoleName.SUPER_ADMIN));

        when(userRepository.findWithRolesAndPermissionsById(adminUser.getId())).thenReturn(Optional.of(adminUser));

        assertThatThrownBy(() -> userService.update(adminUser.getId(), request, adminPrincipal, "10.0.0.1"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("disable or lock their own account");
    }

    @Test
    void shouldRevokeTokensWhenTargetUserIsDisabled() {
        UUID targetId = UUID.randomUUID();
        User target = new User();
        target.setId(targetId);
        target.setUsername("tech");
        target.setEmail("tech@assetflow.local");
        target.setEnabled(true);
        target.setLocked(false);
        target.setRoles(new java.util.HashSet<>(Set.of(itAdminRole)));

        UpdateUserRequest request = new UpdateUserRequest(
                "tech@assetflow.local", null, false, false, Set.of(RoleName.IT_ADMIN));

        when(userRepository.findWithRolesAndPermissionsById(targetId)).thenReturn(Optional.of(target));
        when(roleRepository.findWithPermissionsByNameIn(Set.of(RoleName.IT_ADMIN))).thenReturn(Set.of(itAdminRole));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(userMapper.toResponse(any(User.class))).thenReturn(new UserResponse(
                targetId, "tech", "tech@assetflow.local", null, false, false,
                null, Set.of(RoleName.IT_ADMIN), Instant.now(), Instant.now()));

        userService.update(targetId, request, adminPrincipal, "10.0.0.1");

        verify(refreshTokenRepository).revokeAllActiveByUserId(eq(targetId), any(Instant.class));
    }
}
