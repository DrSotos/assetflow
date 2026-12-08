package com.assetflow.assignment.repository;

import com.assetflow.assignment.entity.AssetAssignment;
import com.assetflow.assignment.entity.AssignmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AssetAssignmentRepository extends JpaRepository<AssetAssignment, UUID> {

    @EntityGraph(attributePaths = {"asset", "asset.category", "employee", "employee.department", "assignedByUser", "returnedByUser"})
    Optional<AssetAssignment> findWithDetailsById(UUID id);

    @EntityGraph(attributePaths = {"asset", "asset.category", "employee", "employee.department", "assignedByUser", "returnedByUser"})
    Page<AssetAssignment> findByStatusOrderByCreatedAtDesc(AssignmentStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"asset", "asset.category", "employee", "employee.department", "assignedByUser", "returnedByUser"})
    Page<AssetAssignment> findByStatusNotOrderByCreatedAtDesc(AssignmentStatus status, Pageable pageable);

    @EntityGraph(attributePaths = {"asset", "asset.category", "employee", "employee.department", "assignedByUser", "returnedByUser"})
    Page<AssetAssignment> findAllByOrderByCreatedAtDesc(Pageable pageable);

    @EntityGraph(attributePaths = {"asset", "asset.category", "employee", "assignedByUser", "returnedByUser"})
    Page<AssetAssignment> findByAssetIdOrderByCreatedAtDesc(UUID assetId, Pageable pageable);

    @EntityGraph(attributePaths = {"asset", "asset.category", "employee", "assignedByUser", "returnedByUser"})
    Page<AssetAssignment> findByEmployeeIdOrderByCreatedAtDesc(UUID employeeId, Pageable pageable);

    @Query("SELECT a.asset.id FROM AssetAssignment a WHERE a.id = :id")
    Optional<UUID> findAssetIdById(UUID id);

    @EntityGraph(attributePaths = {"asset", "asset.category", "employee", "employee.department", "assignedByUser", "returnedByUser"})
    Page<AssetAssignment> findByStatusAndExpectedReturnDateBeforeOrderByExpectedReturnDateAscIdAsc(
            AssignmentStatus status, LocalDate today, Pageable pageable);

    long countByStatusAndExpectedReturnDateBefore(AssignmentStatus status, LocalDate today);

    @Query("""
            SELECT a.id FROM AssetAssignment a
            WHERE a.status = com.assetflow.assignment.entity.AssignmentStatus.ACTIVE
              AND a.expectedReturnDate < :today
              AND (a.overdueReminderFor IS NULL OR a.overdueReminderFor <> a.expectedReturnDate)
            """)
    List<UUID> findOverdueWithoutReminder(LocalDate today);

    Optional<AssetAssignment> findByAssetIdAndStatus(UUID assetId, AssignmentStatus status);

    boolean existsByAssetIdAndStatus(UUID assetId, AssignmentStatus status);

    @EntityGraph(attributePaths = "asset")
    List<AssetAssignment> findByEmployeeIdAndStatus(UUID employeeId, AssignmentStatus status);

    boolean existsByEmployeeIdAndStatus(UUID employeeId, AssignmentStatus status);

    boolean existsByAssetId(UUID assetId);

    @Query("""
            SELECT a FROM AssetAssignment a JOIN FETCH a.asset asset JOIN FETCH a.employee e
            WHERE a.status = 'ACTIVE' AND asset.status = 'ASSIGNED'
              AND e.department.id = COALESCE(:department, e.department.id)
              AND (a.expectedReturnDate BETWEEN :from AND :to OR EXISTS (
                  SELECT o.id FROM Offboarding o
                  WHERE o.employee.id = e.id AND o.cancelledAt IS NULL AND o.completedAt IS NULL
                    AND o.departureDate BETWEEN :from AND :to
              ))
            """)
    List<AssetAssignment> findPlanningReturns(UUID department, LocalDate from, LocalDate to);

    @Query("""
            SELECT FUNCTION('TO_CHAR', a.assignmentDate, 'YYYY-MM') AS month, COUNT(a)
            FROM AssetAssignment a
            WHERE a.assignmentDate >= :fromDate
            GROUP BY FUNCTION('TO_CHAR', a.assignmentDate, 'YYYY-MM')
            ORDER BY month ASC
            """)
    List<Object[]> countMonthlyAssignmentsSince(@Param("fromDate") LocalDate fromDate);
}
