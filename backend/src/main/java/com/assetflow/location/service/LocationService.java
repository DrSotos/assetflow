package com.assetflow.location.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.location.dto.LocationRequest;
import com.assetflow.location.dto.LocationResponse;
import com.assetflow.location.entity.Location;
import com.assetflow.location.mapper.LocationMapper;
import com.assetflow.location.repository.LocationRepository;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class LocationService {

    private final LocationRepository locationRepository;
    private final LocationMapper locationMapper;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public PageResponse<LocationResponse> findAll(String search, Pageable pageable) {
        String pattern = (search == null || search.isBlank())
                ? null
                : "%" + search.trim().toLowerCase(Locale.ROOT) + "%";
        Page<Location> page = locationRepository.search(pattern, pageable);
        return PageResponse.from(page, locationMapper::toResponse);
    }

    @Transactional(readOnly = true)
    public LocationResponse findById(UUID id) {
        Location location = locationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Location", id));
        return locationMapper.toResponse(location);
    }

    @Transactional
    public LocationResponse create(LocationRequest request, UserPrincipal actor, String clientIp) {
        String name = request.name().trim();
        if (locationRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Location already exists with name: " + name);
        }

        Location location = new Location();
        applyFields(location, request, name);
        Location saved = locationRepository.save(location);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "LOCATION_CREATED", "LOCATION", saved.getId(),
                "Created location " + saved.getName(), null, Map.of("name", saved.getName()), clientIp
        );

        return locationMapper.toResponse(saved);
    }

    @Transactional
    public LocationResponse update(UUID id, LocationRequest request, UserPrincipal actor, String clientIp) {
        Location location = locationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Location", id));

        String name = request.name().trim();
        if (!location.getName().equalsIgnoreCase(name) && locationRepository.existsByNameIgnoreCase(name)) {
            throw new ConflictException("Location already exists with name: " + name);
        }

        Map<String, Object> oldValues = auditSnapshot(location);
        applyFields(location, request, name);
        Location saved = locationRepository.save(location);

        auditLogService.record(
                actor.getId(), actor.getUsername(), "LOCATION_UPDATED", "LOCATION", saved.getId(),
                "Updated location " + saved.getName(),
                oldValues, auditSnapshot(saved), clientIp
        );

        return locationMapper.toResponse(saved);
    }

    private void applyFields(Location location, LocationRequest request, String trimmedName) {
        location.setName(trimmedName);
        location.setBuilding(trimToNull(request.building()));
        location.setFloor(trimToNull(request.floor()));
        location.setOfficeAddress(trimToNull(request.officeAddress()));
        location.setDescription(trimToNull(request.description()));
    }

    private Map<String, Object> auditSnapshot(Location location) {
        Map<String, Object> snapshot = new LinkedHashMap<>();
        snapshot.put("name", location.getName());
        snapshot.put("building", location.getBuilding());
        snapshot.put("floor", location.getFloor());
        snapshot.put("officeAddress", location.getOfficeAddress());
        snapshot.put("description", location.getDescription());
        return snapshot;
    }

    private String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
