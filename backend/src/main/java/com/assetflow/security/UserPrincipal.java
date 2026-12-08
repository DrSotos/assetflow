package com.assetflow.security;

import com.assetflow.user.entity.Permission;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.Collections;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

@Getter
public class UserPrincipal implements UserDetails {

    private final UUID id;
    private final String username;
    private final String email;
    private final String password;
    private final UUID employeeId;
    private final boolean enabled;
    private final boolean locked;
    private final Set<RoleName> roles;
    private final Set<String> permissions;
    private final Collection<? extends GrantedAuthority> authorities;

    private UserPrincipal(
            UUID id,
            String username,
            String email,
            String password,
            UUID employeeId,
            boolean enabled,
            boolean locked,
            Set<RoleName> roles,
            Set<String> permissions,
            Collection<? extends GrantedAuthority> authorities
    ) {
        this.id = id;
        this.username = username;
        this.email = email;
        this.password = password;
        this.employeeId = employeeId;
        this.enabled = enabled;
        this.locked = locked;
        this.roles = Collections.unmodifiableSet(roles);
        this.permissions = Collections.unmodifiableSet(permissions);
        this.authorities = Collections.unmodifiableCollection(authorities);
    }

    public static UserPrincipal from(User user) {
        return from(user, true);
    }

    public static UserPrincipal from(User user, boolean departureAllowsAccess) {
        Set<RoleName> roleNames = new HashSet<>();
        Set<String> permissionCodes = new HashSet<>();
        Set<GrantedAuthority> grantedAuthorities = new HashSet<>();

        for (Role role : user.getRoles()) {
            roleNames.add(role.getName());
            grantedAuthorities.add(new SimpleGrantedAuthority("ROLE_" + role.getName().name()));
            for (Permission permission : role.getPermissions()) {
                permissionCodes.add(permission.getCode());
                grantedAuthorities.add(new SimpleGrantedAuthority(permission.getCode()));
            }
        }

        return new UserPrincipal(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getPasswordHash(),
                user.getEmployeeId(),
                user.isEnabled() && departureAllowsAccess,
                user.isLocked(),
                roleNames,
                permissionCodes,
                grantedAuthorities
        );
    }

    public boolean hasRole(RoleName roleName) {
        return roles.contains(roleName);
    }

    public boolean hasPermission(String permissionCode) {
        return permissions.contains(permissionCode);
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return !locked;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }
}
