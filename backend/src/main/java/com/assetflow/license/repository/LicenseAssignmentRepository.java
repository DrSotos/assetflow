package com.assetflow.license.repository;

import com.assetflow.license.entity.LicenseAssignment;
import com.assetflow.license.entity.LicenseAssignmentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LicenseAssignmentRepository extends JpaRepository<LicenseAssignment, UUID> {

    @EntityGraph(attributePaths = {"license", "employee", "employee.department", "assignedByUser", "revokedByUser"})
    Page<LicenseAssignment> findByLicenseIdOrderByAssignedAtDesc(UUID licenseId, Pageable pageable);

    @EntityGraph(attributePaths = {"license", "employee", "assignedByUser", "revokedByUser"})
    Page<LicenseAssignment> findByEmployeeIdOrderByAssignedAtDesc(UUID employeeId, Pageable pageable);

    @EntityGraph(attributePaths = {"license"})
    List<LicenseAssignment> findByEmployeeIdAndStatus(UUID employeeId, LicenseAssignmentStatus status);

    boolean existsByEmployeeIdAndStatus(UUID employeeId, LicenseAssignmentStatus status);

    @EntityGraph(attributePaths = "license")
    List<LicenseAssignment> findByEmployeeIdInAndStatus(Collection<UUID> employeeIds, LicenseAssignmentStatus status);

    boolean existsByLicenseIdAndEmployeeIdAndStatus(UUID licenseId, UUID employeeId, LicenseAssignmentStatus status);

    Optional<LicenseAssignment> findByLicenseIdAndEmployeeIdAndStatus(
            UUID licenseId, UUID employeeId, LicenseAssignmentStatus status);
}
