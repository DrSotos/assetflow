package com.assetflow.department.repository;

import com.assetflow.department.entity.Department;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface DepartmentRepository extends JpaRepository<Department, UUID> {

    boolean existsByCodeIgnoreCase(String code);

    boolean existsByNameIgnoreCase(String name);

    @EntityGraph(attributePaths = "manager")
    Optional<Department> findWithManagerById(UUID id);

    @EntityGraph(attributePaths = "manager")
    @Query("""
            SELECT d FROM Department d
            WHERE (:search IS NULL OR LOWER(d.name) LIKE :search OR LOWER(d.code) LIKE :search)
            """)
    Page<Department> search(@Param("search") String search, Pageable pageable);
}
