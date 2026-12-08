package com.assetflow.asset.service;

import com.assetflow.asset.dto.AssetCreateRequest;
import com.assetflow.asset.dto.AssetResponse;
import com.assetflow.asset.dto.AssetStatusUpdateRequest;
import com.assetflow.asset.dto.AssetUpdateRequest;
import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCategory;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.mapper.AssetMapper;
import com.assetflow.asset.repository.AssetCategoryRepository;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.asset.repository.AssetSpecifications;
import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ForbiddenException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.location.entity.Location;
import com.assetflow.location.repository.LocationRepository;
import com.assetflow.maintenance.dto.MaintenanceResponse;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.mapper.MaintenanceMapper;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.maintenance.repository.MaintenanceSpecifications;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVPrinter;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.OutputStreamWriter;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class AssetService {

    private static final List<MaintenanceStatus> ACTIVE_MAINTENANCE_STATUSES =
            List.of(MaintenanceStatus.REPORTED, MaintenanceStatus.IN_PROGRESS);

    private final AssetRepository assetRepository;
    private final AssetCategoryRepository categoryRepository;
    private final LocationRepository locationRepository;
    private final AssetAssignmentRepository assignmentRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final AssetMapper assetMapper;
    private final AssignmentMapper assignmentMapper;
    private final MaintenanceMapper maintenanceMapper;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public PageResponse<AssetResponse> findAll(
            String search,
            String category,
            AssetStatus status,
            AssetCondition condition,
            UUID departmentId,
            UUID locationId,
            Pageable pageable
    ) {
        Specification<Asset> spec = AssetSpecifications.withFilters(
                search, category, status, condition, departmentId, locationId);
        Page<Asset> page = assetRepository.findAll(spec, pageable);
        return PageResponse.from(page, assetMapper::toResponse);
    }

    @Transactional(readOnly = true)
    public AssetResponse findById(UUID id, UserPrincipal currentUser) {
        Asset asset = assetRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Asset", id));

        if (!currentUser.hasPermission("ASSET_READ")) {
            UUID assignedEmployeeId = asset.getCurrentEmployee() != null
                    ? asset.getCurrentEmployee().getId()
                    : null;
            if (currentUser.getEmployeeId() == null || !currentUser.getEmployeeId().equals(assignedEmployeeId)) {
                throw new ForbiddenException("You do not have permission to view this asset");
            }
        }
        return assetMapper.toResponse(asset);
    }

    @Transactional
    public AssetResponse create(AssetCreateRequest request, UserPrincipal actor, String clientIp) {
        validateWarrantyDates(request.purchaseDate(), request.warrantyExpirationDate());
        String assetTag = normalizeTag(request.assetTag());
        String serialNumber = trimToNull(request.serialNumber());

        if (assetRepository.existsByAssetTagIgnoreCase(assetTag)) {
            throw new ConflictException("Asset tag already exists: " + assetTag);
        }
        if (serialNumber != null && assetRepository.existsBySerialNumberIgnoreCase(serialNumber)) {
            throw new ConflictException("Serial number already exists: " + serialNumber);
        }

        AssetCategory category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("AssetCategory", request.categoryId()));
        Location location = resolveLocation(request.locationId());

        Asset asset = new Asset();
        asset.setAssetTag(assetTag);
        asset.setName(request.name().trim());
        asset.setCategory(category);
        asset.setManufacturer(request.manufacturer().trim());
        asset.setModel(request.model().trim());
        asset.setSerialNumber(serialNumber);
        asset.setPurchaseDate(request.purchaseDate());
        asset.setPurchasePrice(request.purchasePrice());
        asset.setWarrantyExpirationDate(request.warrantyExpirationDate());
        asset.setSupplier(trimToNull(request.supplier()));
        asset.setCondition(request.condition());
        asset.setStatus(AssetStatus.AVAILABLE);
        asset.setLocation(location);
        asset.setNotes(trimToNull(request.notes()));

        Asset saved = assetRepository.save(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "ASSET_CREATED", "ASSET", saved.getId(),
                "Registered asset " + saved.getAssetTag() + " (" + saved.getName() + ")",
                null, assetAuditSnapshot(saved), clientIp
        );

        return assetMapper.toResponse(saved);
    }

    @Transactional
    public AssetResponse update(UUID id, AssetUpdateRequest request, UserPrincipal actor, String clientIp) {
        Asset asset = assetRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Asset", id));

        validateWarrantyDates(request.purchaseDate(), request.warrantyExpirationDate());
        String assetTag = normalizeTag(request.assetTag());
        String serialNumber = trimToNull(request.serialNumber());

        if (!asset.getAssetTag().equalsIgnoreCase(assetTag)
                && assetRepository.existsByAssetTagIgnoreCase(assetTag)) {
            throw new ConflictException("Asset tag already exists: " + assetTag);
        }
        if (serialNumber != null
                && (asset.getSerialNumber() == null || !asset.getSerialNumber().equalsIgnoreCase(serialNumber))
                && assetRepository.existsBySerialNumberIgnoreCase(serialNumber)) {
            throw new ConflictException("Serial number already exists: " + serialNumber);
        }

        Map<String, Object> oldSnapshot = assetUpdateAuditSnapshot(asset);

        AssetCategory category = categoryRepository.findById(request.categoryId())
                .orElseThrow(() -> new ResourceNotFoundException("AssetCategory", request.categoryId()));
        Location location = resolveLocation(request.locationId());

        asset.setAssetTag(assetTag);
        asset.setName(request.name().trim());
        asset.setCategory(category);
        asset.setManufacturer(request.manufacturer().trim());
        asset.setModel(request.model().trim());
        asset.setSerialNumber(serialNumber);
        asset.setPurchaseDate(request.purchaseDate());
        asset.setPurchasePrice(request.purchasePrice());
        asset.setWarrantyExpirationDate(request.warrantyExpirationDate());
        asset.setSupplier(trimToNull(request.supplier()));
        asset.setCondition(request.condition());
        asset.setLocation(location);
        asset.setNotes(trimToNull(request.notes()));

        Asset saved = assetRepository.save(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "ASSET_UPDATED", "ASSET", saved.getId(),
                "Updated asset " + saved.getAssetTag(),
                oldSnapshot, assetUpdateAuditSnapshot(saved), clientIp
        );

        return assetMapper.toResponse(saved);
    }

    @Transactional
    public AssetResponse updateStatus(
            UUID id,
            AssetStatusUpdateRequest request,
            UserPrincipal actor,
            String clientIp
    ) {
        Asset asset = assetRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Asset", id));

        AssetStatus previousStatus = asset.getStatus();
        AssetStatus targetStatus = request.status();

        if (previousStatus == targetStatus) {
            return assetMapper.toResponse(assetRepository.findWithDetailsById(id).orElse(asset));
        }

        if (targetStatus == AssetStatus.ASSIGNED) {
            throw new BusinessRuleException("Assets can only enter ASSIGNED status through the assignment workflow");
        }
        if (targetStatus == AssetStatus.IN_REPAIR) {
            throw new BusinessRuleException("Create a maintenance record to move an asset into IN_REPAIR");
        }

        boolean hasActiveAssignment = assignmentRepository.existsByAssetIdAndStatus(id, AssignmentStatus.ACTIVE);
        boolean hasActiveMaintenance = maintenanceRepository.existsByAssetIdAndStatusIn(id, ACTIVE_MAINTENANCE_STATUSES);

        if (targetStatus == AssetStatus.RETIRED) {
            if (hasActiveAssignment) {
                throw new BusinessRuleException("Cannot retire an asset that has an active assignment");
            }
            if (hasActiveMaintenance) {
                throw new BusinessRuleException("Cannot retire an asset undergoing active maintenance");
            }
            asset.setRetiredAt(Instant.now());
        } else if (targetStatus == AssetStatus.AVAILABLE) {
            if (hasActiveAssignment || hasActiveMaintenance) {
                throw new BusinessRuleException(
                        "Cannot mark asset AVAILABLE while an active assignment or maintenance exists");
            }
            asset.setRetiredAt(null);
        } else if (targetStatus == AssetStatus.LOST) {
            if (hasActiveAssignment) {
                throw new BusinessRuleException("Close the active assignment before marking asset as LOST");
            }
            if (hasActiveMaintenance) {
                throw new BusinessRuleException("Cannot mark asset LOST while active maintenance exists");
            }
        }

        asset.setStatus(targetStatus);
        assetRepository.save(asset);

        String actionType = targetStatus == AssetStatus.RETIRED ? "ASSET_RETIRED" : "ASSET_STATUS_UPDATED";
        auditLogService.record(
                actor.getId(), actor.getUsername(), actionType, "ASSET", asset.getId(),
                "Changed status of asset " + asset.getAssetTag() + " from " + previousStatus + " to " + targetStatus
                        + (request.reason() != null ? ": " + request.reason().trim() : ""),
                Map.of("status", previousStatus.name()),
                Map.of("status", targetStatus.name()),
                clientIp
        );

        return assetMapper.toResponse(assetRepository.findWithDetailsById(id).orElse(asset));
    }

    @Transactional
    public void delete(UUID id, UserPrincipal actor, String clientIp) {
        Asset asset = assetRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Asset", id));

        if (assignmentRepository.existsByAssetId(id) || maintenanceRepository.existsByAssetId(id)) {
            throw new ConflictException(
                    "Asset has historical assignment or maintenance records and cannot be deleted; retire it instead.");
        }

        String assetTag = asset.getAssetTag();
        assetRepository.delete(asset);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "ASSET_DELETED", "ASSET", id,
                "Deleted unreferenced asset " + assetTag,
                Map.of("assetTag", assetTag), null, clientIp
        );
    }

    private void validateWarrantyDates(LocalDate purchaseDate, LocalDate warrantyExpirationDate) {
        if (purchaseDate != null && warrantyExpirationDate != null && warrantyExpirationDate.isBefore(purchaseDate)) {
            throw new BusinessRuleException("Warranty expiration cannot be earlier than the purchase date.");
        }
    }

    @Transactional(readOnly = true)
    public PageResponse<AssignmentResponse> findAssignments(UUID assetId, Pageable pageable) {
        ensureAssetExists(assetId);
        return PageResponse.from(
                assignmentRepository.findByAssetIdOrderByCreatedAtDesc(assetId, pageable),
                assignmentMapper::toResponse
        );
    }

    @Transactional(readOnly = true)
    public PageResponse<MaintenanceResponse> findMaintenanceHistory(UUID assetId, Pageable pageable, UserPrincipal actor) {
        ensureAssetExists(assetId);
        if (actor.hasPermission("MAINTENANCE_READ_ALL")) {
            return PageResponse.from(maintenanceRepository.findByAssetIdOrderByCreatedAtDesc(assetId, pageable),
                    maintenanceMapper::toResponse);
        }
        var scope = MaintenanceSpecifications.withFilters(null, null, assetId, actor.getId());
        var page = PageRequest.of(pageable.getPageNumber(), pageable.getPageSize(), Sort.by(Sort.Direction.DESC, "createdAt"));
        return PageResponse.from(maintenanceRepository.findAll(scope, page), maintenanceMapper::toResponse);
    }

    @Transactional(readOnly = true)
    public byte[] exportCsv(
            String search,
            String category,
            AssetStatus status,
            AssetCondition condition,
            UUID departmentId,
            UUID locationId
    ) {
        Specification<Asset> spec = AssetSpecifications.withFilters(
                search, category, status, condition, departmentId, locationId);
        List<Asset> assets = assetRepository.findAll(spec);

        try (ByteArrayOutputStream out = new ByteArrayOutputStream();
             OutputStreamWriter writer = new OutputStreamWriter(out, StandardCharsets.UTF_8);
             CSVPrinter printer = new CSVPrinter(writer, CSVFormat.DEFAULT.builder()
                     .setHeader("Asset Tag", "Name", "Category", "Manufacturer", "Model",
                             "Serial Number", "Status", "Condition", "Location",
                             "Assigned Employee", "Purchase Date", "Purchase Price", "Warranty Expiration")
                     .get())) {

            for (Asset a : assets) {
                printer.printRecord(
                        a.getAssetTag(),
                        a.getName(),
                        a.getCategory().getName(),
                        a.getManufacturer(),
                        a.getModel(),
                        a.getSerialNumber(),
                        a.getStatus().name(),
                        a.getCondition().name(),
                        a.getLocation() != null ? a.getLocation().getName() : "",
                        a.getCurrentEmployee() != null ? a.getCurrentEmployee().getFullName() : "",
                        a.getPurchaseDate(),
                        a.getPurchasePrice(),
                        a.getWarrantyExpirationDate()
                );
            }
            printer.flush();
            return out.toByteArray();
        } catch (IOException ex) {
            throw new IllegalStateException("Failed to generate asset CSV export", ex);
        }
    }

    private void ensureAssetExists(UUID assetId) {
        if (!assetRepository.existsById(assetId)) {
            throw new ResourceNotFoundException("Asset", assetId);
        }
    }

    private Location resolveLocation(UUID locationId) {
        if (locationId == null) {
            return null;
        }
        return locationRepository.findById(locationId)
                .orElseThrow(() -> new ResourceNotFoundException("Location", locationId));
    }

    private String normalizeTag(String tag) {
        return tag.trim().toUpperCase(Locale.ROOT);
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private Map<String, Object> assetAuditSnapshot(Asset a) {
        Map<String, Object> map = new HashMap<>();
        map.put("assetTag", a.getAssetTag());
        map.put("name", a.getName());
        map.put("category", a.getCategory().getCode());
        map.put("status", a.getStatus().name());
        map.put("condition", a.getCondition().name());
        return map;
    }

    private Map<String, Object> assetUpdateAuditSnapshot(Asset asset) {
        Map<String, Object> values = assetAuditSnapshot(asset);
        LocalDate expiration = asset.getWarrantyExpirationDate();
        values.put("warrantyExpirationDate", expiration == null ? null : expiration.toString());
        values.put("notes", asset.getNotes());
        return values;
    }
}
