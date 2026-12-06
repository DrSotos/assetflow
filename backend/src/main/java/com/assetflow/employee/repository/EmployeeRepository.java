package com.assetflow.employee.repository;

import com.assetflow.employee.entity.Employee;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.Nullable;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EmployeeRepository extends JpaRepository<Employee, UUID>, JpaSpecificationExecutor<Employee> {

    @EntityGraph(attributePaths = {"department", "officeLocation"})
    Optional<Employee> findWithDetailsById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT e FROM Employee e WHERE e.id = :id")
    Optional<Employee> findByIdForUpdate(@Param("id") UUID id);

    @Override
    @EntityGraph(attributePaths = {"department", "officeLocation"})
    Page<Employee> findAll(@Nullable Specification<Employee> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"department", "officeLocation"})
    Page<Employee> findByDepartmentId(UUID departmentId, Pageable pageable);

    boolean existsByEmployeeCodeIgnoreCase(String employeeCode);

    boolean existsByWorkEmailIgnoreCase(String workEmail);

    long countByDepartmentId(UUID departmentId);

    @org.springframework.data.jpa.repository.Query("""
            SELECT e.department.id, COUNT(e)
            FROM Employee e
            WHERE e.department.id IN :departmentIds
            GROUP BY e.department.id
            """)
    List<Object[]> countEmployeesByDepartmentIds(@org.springframework.data.repository.query.Param("departmentIds") Collection<UUID> departmentIds);
}
