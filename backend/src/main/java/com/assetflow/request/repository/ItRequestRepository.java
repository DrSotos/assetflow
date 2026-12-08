package com.assetflow.request.repository;

import com.assetflow.request.entity.ItRequest;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ItRequestRepository extends JpaRepository<ItRequest, UUID>, JpaSpecificationExecutor<ItRequest> {
    interface DemandCount {
        ItRequest.Kind getKind();
        ItRequest.Status getStatus();
        long getTotal();
    }

    @Query("""
            SELECT r.kind AS kind, r.status AS status, COUNT(r) AS total FROM ItRequest r
            WHERE r.kind IN ('EQUIPMENT', 'SOFTWARE') AND r.status IN ('PENDING', 'APPROVED')
              AND r.employee.department.id = COALESCE(:department, r.employee.department.id)
            GROUP BY r.kind, r.status
            """)
    List<DemandCount> countPlanningDemand(UUID department);

    @Override
    @EntityGraph(attributePaths = {"employee", "asset", "maintenance", "equipmentAssignment.asset", "licenseAssignment.license"})
    Page<ItRequest> findAll(Specification<ItRequest> filters, Pageable pageable);

    @EntityGraph(attributePaths = {"employee", "asset", "maintenance", "equipmentAssignment.asset", "licenseAssignment.license"})
    Optional<ItRequest> findWithDetailsById(UUID id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM ItRequest r WHERE r.id = :id")
    Optional<ItRequest> findByIdForUpdate(UUID id);
}
