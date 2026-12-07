package com.assetflow.maintenance.repository;

import com.assetflow.maintenance.entity.MaintenanceRecord;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.Nullable;

import java.math.BigDecimal;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MaintenanceRepository extends JpaRepository<MaintenanceRecord, UUID>, JpaSpecificationExecutor<MaintenanceRecord> {

    @EntityGraph(attributePaths = {"asset", "asset.category", "reportedByUser", "assignedTechnician"})
    Optional<MaintenanceRecord> findWithDetailsById(UUID id);

    @Query("SELECT m.asset.id FROM MaintenanceRecord m WHERE m.id = :id")
    Optional<UUID> findAssetIdById(@Param("id") UUID id);

    @Override
    @EntityGraph(attributePaths = {"asset", "asset.category", "reportedByUser", "assignedTechnician"})
    Page<MaintenanceRecord> findAll(@Nullable Specification<MaintenanceRecord> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"asset", "reportedByUser", "assignedTechnician"})
    Page<MaintenanceRecord> findByAssetIdOrderByCreatedAtDesc(UUID assetId, Pageable pageable);

    boolean existsByAssetIdAndStatusIn(UUID assetId, Collection<MaintenanceStatus> statuses);

    boolean existsByAssetIdAndIdNotAndStatusIn(UUID assetId, UUID excludeId, Collection<MaintenanceStatus> statuses);

    boolean existsByAssetId(UUID assetId);

    long countByStatusIn(Collection<MaintenanceStatus> statuses);

    @Query("SELECT COALESCE(SUM(m.repairCost), 0) FROM MaintenanceRecord m WHERE m.status = 'COMPLETED'")
    BigDecimal sumCompletedRepairCosts();

    @Query("""
            SELECT m.priority, COUNT(m)
            FROM MaintenanceRecord m
            WHERE m.status IN ('REPORTED', 'IN_PROGRESS')
            GROUP BY m.priority
            """)
    List<Object[]> countOpenByPriority();

    @Query("""
            SELECT m.status, COUNT(m)
            FROM MaintenanceRecord m
            GROUP BY m.status
            """)
    List<Object[]> countGroupedByStatus();

    @Query("""
            SELECT a.category.name, COUNT(m), COALESCE(SUM(m.repairCost), 0)
            FROM MaintenanceRecord m
            JOIN m.asset a
            GROUP BY a.category.name
            ORDER BY COUNT(m) DESC
            """)
    List<Object[]> summarizeByAssetCategory();
}
