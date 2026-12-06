package com.assetflow.asset.repository;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetStatus;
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

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AssetRepository extends JpaRepository<Asset, UUID>, JpaSpecificationExecutor<Asset> {

    @EntityGraph(attributePaths = {"category", "location", "currentEmployee", "currentEmployee.department"})
    Optional<Asset> findWithDetailsById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Asset a WHERE a.id = :id")
    Optional<Asset> findByIdForUpdate(@Param("id") UUID id);

    @Override
    @EntityGraph(attributePaths = {"category", "location", "currentEmployee", "currentEmployee.department"})
    Page<Asset> findAll(@Nullable Specification<Asset> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"category", "location", "currentEmployee", "currentEmployee.department"})
    List<Asset> findAll(@Nullable Specification<Asset> spec);

    @EntityGraph(attributePaths = {"category", "location"})
    List<Asset> findByCurrentEmployeeId(UUID employeeId);

    boolean existsByAssetTagIgnoreCase(String assetTag);

    boolean existsBySerialNumberIgnoreCase(String serialNumber);

    long countByStatus(AssetStatus status);

    @Query("""
            SELECT a.category.name, COUNT(a)
            FROM Asset a
            GROUP BY a.category.name
            ORDER BY COUNT(a) DESC
            """)
    List<Object[]> countByCategory();

    @Query("""
            SELECT a.status, COUNT(a)
            FROM Asset a
            GROUP BY a.status
            """)
    List<Object[]> countGroupedByStatus();

    @Query("""
            SELECT COALESCE(d.name, 'Unassigned'), COUNT(a)
            FROM Asset a
            LEFT JOIN a.currentEmployee e
            LEFT JOIN e.department d
            GROUP BY d.name
            ORDER BY COUNT(a) DESC
            """)
    List<Object[]> countByDepartment();

    @Query("""
            SELECT COALESCE(l.name, 'Unassigned'), COUNT(a)
            FROM Asset a
            LEFT JOIN a.location l
            GROUP BY l.name
            ORDER BY COUNT(a) DESC
            """)
    List<Object[]> countByLocation();

    @Query("""
            SELECT a FROM Asset a
            JOIN FETCH a.category
            WHERE a.warrantyExpirationDate IS NOT NULL
              AND a.warrantyExpirationDate BETWEEN :fromDate AND :toDate
              AND a.status NOT IN ('RETIRED', 'LOST')
            ORDER BY a.warrantyExpirationDate ASC
            """)
    List<Asset> findWarrantiesExpiringBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT COUNT(a) FROM Asset a
            WHERE a.warrantyExpirationDate IS NOT NULL
              AND a.warrantyExpirationDate BETWEEN :fromDate AND :toDate
              AND a.status NOT IN ('RETIRED', 'LOST')
            """)
    long countWarrantiesExpiringBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT a.currentEmployee.id, COUNT(a)
            FROM Asset a
            WHERE a.currentEmployee.id IN :employeeIds
            GROUP BY a.currentEmployee.id
            """)
    List<Object[]> countAssignedAssetsByEmployeeIds(@Param("employeeIds") Collection<UUID> employeeIds);
}
