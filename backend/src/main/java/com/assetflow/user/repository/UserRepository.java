package com.assetflow.user.repository;

import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.lang.Nullable;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID>, JpaSpecificationExecutor<User> {

    @EntityGraph(attributePaths = {"roles", "roles.permissions"})
    Optional<User> findWithRolesAndPermissionsById(UUID id);

    @EntityGraph(attributePaths = {"roles", "roles.permissions"})
    Optional<User> findWithRolesAndPermissionsByUsernameIgnoreCase(String username);

    @EntityGraph(attributePaths = {"roles", "roles.permissions"})
    Optional<User> findWithRolesAndPermissionsByEmailIgnoreCase(String email);

    @Override
    @EntityGraph(attributePaths = {"roles"})
    Page<User> findAll(@Nullable Specification<User> spec, Pageable pageable);

    Optional<User> findByEmployeeId(UUID employeeId);

    List<User> findDistinctByEnabledTrueAndLockedFalseAndRolesNameIn(Collection<RoleName> roles);

    @Query("""
            SELECT u FROM User u WHERE u.enabled = true AND u.locked = false
            AND EXISTS (SELECT r FROM u.roles r WHERE r.name = :role)
            AND LOWER(u.username) LIKE LOWER(CONCAT('%', :search, '%'))
            ORDER BY u.username
            """)
    Page<User> findTechnicians(RoleName role, String search, Pageable pageable);

    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByEmployeeId(UUID employeeId);
}
