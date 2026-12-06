package com.assetflow.user.repository;

import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

public interface RoleRepository extends JpaRepository<Role, UUID> {

    Optional<Role> findByName(RoleName name);

    @EntityGraph(attributePaths = "permissions")
    Set<Role> findWithPermissionsByNameIn(Collection<RoleName> names);

    @EntityGraph(attributePaths = "permissions")
    List<Role> findAllByOrderByNameAsc();
}
