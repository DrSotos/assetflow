package com.assetflow.user.mapper;

import com.assetflow.config.CentralMapperConfig;
import com.assetflow.user.dto.PermissionResponse;
import com.assetflow.user.dto.RoleResponse;
import com.assetflow.user.dto.UserResponse;
import com.assetflow.user.entity.Permission;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

import java.util.Set;
import java.util.stream.Collectors;

@Mapper(config = CentralMapperConfig.class)
public interface UserMapper {

    @Mapping(target = "roles", expression = "java(mapRoleNames(user.getRoles()))")
    UserResponse toResponse(User user);

    @Mapping(target = "permissions", expression = "java(mapPermissionCodes(role.getPermissions()))")
    RoleResponse toRoleResponse(Role role);

    PermissionResponse toPermissionResponse(Permission permission);

    default Set<RoleName> mapRoleNames(Set<Role> roles) {
        if (roles == null) {
            return Set.of();
        }
        return roles.stream().map(Role::getName).collect(Collectors.toUnmodifiableSet());
    }

    default Set<String> mapPermissionCodes(Set<Permission> permissions) {
        if (permissions == null) {
            return Set.of();
        }
        return permissions.stream().map(Permission::getCode).collect(Collectors.toUnmodifiableSet());
    }
}
