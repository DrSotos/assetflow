package com.assetflow.location.service;

import com.assetflow.audit.service.AuditLogService;
import com.assetflow.exception.ConflictException;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.location.dto.LocationRequest;
import com.assetflow.location.dto.LocationResponse;
import com.assetflow.location.entity.Location;
import com.assetflow.location.mapper.LocationMapper;
import com.assetflow.location.repository.LocationRepository;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.assertArg;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class LocationServiceTest {

    @Mock
    private LocationRepository locationRepository;
    @Mock
    private LocationMapper locationMapper;
    @Mock
    private AuditLogService auditLogService;

    private LocationService locationService;
    private UserPrincipal adminPrincipal;

    @BeforeEach
    void setUp() {
        locationService = new LocationService(locationRepository, locationMapper, auditLogService);

        Role role = new Role();
        role.setName(RoleName.IT_ADMIN);
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername("it.admin");
        user.setEmail("it.admin@assetflow.local");
        user.setPasswordHash("x");
        user.setRoles(Set.of(role));
        adminPrincipal = UserPrincipal.from(user);
    }

    @Test
    void shouldCreateLocationAndRecordAuditLog() {
        LocationRequest request = new LocationRequest(" Athens HQ ", " Tower A ", " 3 ", " 120 Kifisias ", null);

        when(locationRepository.existsByNameIgnoreCase("Athens HQ")).thenReturn(false);
        when(locationRepository.save(any(Location.class))).thenAnswer(inv -> {
            Location l = inv.getArgument(0);
            l.setId(UUID.randomUUID());
            return l;
        });
        when(locationMapper.toResponse(any(Location.class))).thenAnswer(inv -> {
            Location l = inv.getArgument(0);
            return new LocationResponse(l.getId(), l.getName(), l.getBuilding(), l.getFloor(),
                    l.getOfficeAddress(), l.getDescription(), Instant.now(), Instant.now());
        });

        LocationResponse response = locationService.create(request, adminPrincipal, "127.0.0.1");

        assertThat(response.name()).isEqualTo("Athens HQ");
        assertThat(response.building()).isEqualTo("Tower A");
        verify(auditLogService).record(eq(adminPrincipal.getId()), eq("it.admin"),
                eq("LOCATION_CREATED"), eq("LOCATION"), eq(response.id()), any(), any(), any(), eq("127.0.0.1"));
    }

    @Test
    void shouldRejectDuplicateLocationNameOnUpdate() {
        UUID id = UUID.randomUUID();
        Location existing = new Location();
        existing.setId(id);
        existing.setName("Athens HQ");

        when(locationRepository.findById(id)).thenReturn(Optional.of(existing));
        when(locationRepository.existsByNameIgnoreCase("Thessaloniki Hub")).thenReturn(true);

        assertThatThrownBy(() -> locationService.update(
                id, new LocationRequest("Thessaloniki Hub", null, null, null, null), adminPrincipal, "127.0.0.1"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void shouldAuditFloorChangeWithoutRenamingLocation() {
        UUID id = UUID.randomUUID();
        Location location = new Location();
        location.setId(id);
        location.setName("QA Office");
        location.setFloor("1");
        when(locationRepository.findById(id)).thenReturn(Optional.of(location));
        when(locationRepository.save(location)).thenReturn(location);

        locationService.update(id, new LocationRequest("QA Office", null, "2", null, null), adminPrincipal, "127.0.0.1");

        verify(auditLogService).record(eq(adminPrincipal.getId()), eq("it.admin"), eq("LOCATION_UPDATED"),
                eq("LOCATION"), eq(id), any(),
                assertArg(before -> assertThat(before).containsEntry("floor", "1").containsEntry("building", null)),
                assertArg(after -> assertThat(after).containsEntry("floor", "2").containsEntry("building", null)),
                eq("127.0.0.1"));
    }

    @Test
    void shouldThrowWhenLocationNotFound() {
        UUID id = UUID.randomUUID();
        when(locationRepository.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> locationService.findById(id))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
