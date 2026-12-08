package com.assetflow.employee.repository;

import com.assetflow.employee.entity.Offboarding;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OffboardingRepository extends JpaRepository<Offboarding, UUID> {
    Optional<Offboarding> findFirstByEmployeeIdOrderByCreatedAtDesc(UUID employeeId);

    Optional<Offboarding> findByEmployeeIdAndCancelledAtIsNull(UUID employeeId);

    boolean existsByEmployeeIdAndCancelledAtIsNullAndDepartureDateLessThanEqual(UUID employeeId, LocalDate today);

    interface DueDate {
        UUID getEmployeeId();
        LocalDate getDepartureDate();
    }

    @Query("""
            SELECT o.employee.id AS employeeId, o.departureDate AS departureDate FROM Offboarding o
            WHERE o.employee.id IN :employeeIds AND o.cancelledAt IS NULL AND o.departureDate <= :today
            """)
    List<DueDate> findEffectiveDepartures(Collection<UUID> employeeIds, LocalDate today);

    @Query("""
            SELECT o.employee.id FROM Offboarding o
            WHERE o.cancelledAt IS NULL AND o.completedAt IS NULL AND o.departureDate <= :today
            """)
    List<UUID> findDueEmployeeIds(LocalDate today);

    @Query("""
            SELECT o FROM Offboarding o JOIN FETCH o.employee
            WHERE o.cancelledAt IS NULL AND o.completedAt IS NULL
            ORDER BY o.departureDate, o.createdAt
            """)
    List<Offboarding> findOpen();

    @Query("""
            SELECT o FROM Offboarding o JOIN FETCH o.employee e
            WHERE o.cancelledAt IS NULL AND o.completedAt IS NULL
              AND o.departureDate BETWEEN :from AND :to
              AND e.department.id = COALESCE(:department, e.department.id)
            ORDER BY o.departureDate, o.id
            """)
    List<Offboarding> findOpenInRange(UUID department, LocalDate from, LocalDate to);

    @Query(value = """
            SELECT o FROM Offboarding o JOIN FETCH o.employee
            WHERE (o.cancelledAt IS NOT NULL OR o.completedAt IS NOT NULL)
              AND o.employee.id = COALESCE(:employeeId, o.employee.id)
            ORDER BY o.createdAt DESC, o.id DESC
            """, countQuery = """
            SELECT COUNT(o) FROM Offboarding o
            WHERE (o.cancelledAt IS NOT NULL OR o.completedAt IS NOT NULL)
              AND o.employee.id = COALESCE(:employeeId, o.employee.id)
            """)
    Page<Offboarding> findHistory(UUID employeeId, Pageable pageable);
}
