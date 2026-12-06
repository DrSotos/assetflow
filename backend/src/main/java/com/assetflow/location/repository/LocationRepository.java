package com.assetflow.location.repository;

import com.assetflow.location.entity.Location;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.UUID;

public interface LocationRepository extends JpaRepository<Location, UUID> {

    boolean existsByNameIgnoreCase(String name);

    @Query("""
            SELECT l FROM Location l
            WHERE (:search IS NULL OR LOWER(l.name) LIKE :search
                   OR LOWER(COALESCE(l.building, '')) LIKE :search
                   OR LOWER(COALESCE(l.officeAddress, '')) LIKE :search)
            """)
    Page<Location> search(@Param("search") String search, Pageable pageable);
}
