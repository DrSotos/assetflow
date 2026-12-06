package com.assetflow.license.repository;

import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.SoftwareLicense;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.lang.Nullable;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SoftwareLicenseRepository extends JpaRepository<SoftwareLicense, UUID>, JpaSpecificationExecutor<SoftwareLicense> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM SoftwareLicense l WHERE l.id = :id")
    Optional<SoftwareLicense> findByIdForUpdate(@Param("id") UUID id);

    @Override
    Page<SoftwareLicense> findAll(@Nullable Specification<SoftwareLicense> spec, Pageable pageable);

    long countByStatus(LicenseStatus status);

    @Query("""
            SELECT l FROM SoftwareLicense l
            WHERE l.status = 'ACTIVE'
              AND l.expirationDate IS NOT NULL
              AND l.expirationDate BETWEEN :fromDate AND :toDate
            ORDER BY l.expirationDate ASC
            """)
    List<SoftwareLicense> findExpiringBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("""
            SELECT COUNT(l) FROM SoftwareLicense l
            WHERE l.status = 'ACTIVE'
              AND l.expirationDate IS NOT NULL
              AND l.expirationDate BETWEEN :fromDate AND :toDate
            """)
    long countExpiringBetween(
            @Param("fromDate") LocalDate fromDate,
            @Param("toDate") LocalDate toDate
    );

    @Query("SELECT COALESCE(SUM(l.totalPurchasedSeats), 0), COALESCE(SUM(l.allocatedSeats), 0) FROM SoftwareLicense l WHERE l.status = 'ACTIVE'")
    List<Object[]> summarizeSeatUtilization();
}
