package com.assetflow.employee.repository;

import com.assetflow.employee.entity.Offboarding;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OffboardingRepository extends JpaRepository<Offboarding, UUID> {
    Optional<Offboarding> findFirstByEmployeeIdOrderByCreatedAtDesc(UUID employeeId);

    Optional<Offboarding> findByEmployeeIdAndCancelledAtIsNull(UUID employeeId);

    boolean existsByEmployeeIdAndCancelledAtIsNullAndDepartureDateLessThanEqual(UUID employeeId, LocalDate today);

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
}
