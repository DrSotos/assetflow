package com.assetflow.asset.service;

import com.assetflow.asset.dto.AssetCreateRequest;
import com.assetflow.asset.dto.AssetResponse;
import com.assetflow.asset.dto.AssetStatusUpdateRequest;
import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCategory;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.mapper.AssetMapper;
import com.assetflow.asset.repository.AssetCategoryRepository;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.mapper.AssignmentMapper;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.audit.service.AuditLogService;
import com.assetflow.config.AppProperties;
import com.assetflow.exception.BusinessRuleException;
import com.assetflow.exception.ConflictException;
import com.assetflow.location.repository.LocationRepository;
import com.assetflow.maintenance.mapper.MaintenanceMapper;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AssetServiceTest {

    @Mock
    private AssetRepository assetRepository;
    @Mock
    private AssetCategoryRepository categoryRepository;
    @Mock
    private LocationRepository locationRepository;
    @Mock
    private AssetAssignmentRepository assignmentRepository;
    @Mock
    private MaintenanceRepository maintenanceRepository;
    @Mock
    private AuditLogService auditLogService;

    private AssetService assetService;
    private UserPrincipal admin;
    private AssetCategory laptopCategory;

    @BeforeEach
    void setUp() {
        AppProperties props = new AppProperties(null, null, new AppProperties.NotificationProperties(30, 30, 2));
        assetService = new AssetService(
                assetRepository, categoryRepository, locationRepository,
                assignmentRepository, maintenanceRepository,
                new AssetMapper(props), new AssignmentMapper(), new MaintenanceMapper(), auditLogService
        );

        Role role = new Role();
        role.setName(RoleName.IT_ADMIN);
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername("it.admin");
        user.setEmail("it.admin@assetflow.local");
        user.setPasswordHash("x");
        user.setRoles(Set.of(role));
        admin = UserPrincipal.from(user);

        laptopCategory = new AssetCategory();
        laptopCategory.setId(UUID.randomUUID());
        laptopCategory.setCode("LAPTOP");
        laptopCategory.setName("Laptops");
    }

    @Test
    void shouldCreateAssetWithNormalizedTagAndAvailableStatus() {
        AssetCreateRequest request = new AssetCreateRequest(
                " af-lap-100 ", "MacBook Pro", laptopCategory.getId(),
                "Apple", "M3 Pro", "SN-999", LocalDate.now(), new BigDecimal("2500.00"),
                LocalDate.now().plusYears(2), "Apple Store", AssetCondition.NEW, null, null
        );

        when(assetRepository.existsByAssetTagIgnoreCase("AF-LAP-100")).thenReturn(false);
        when(assetRepository.existsBySerialNumberIgnoreCase("SN-999")).thenReturn(false);
        when(categoryRepository.findById(laptopCategory.getId())).thenReturn(Optional.of(laptopCategory));
        when(assetRepository.save(any(Asset.class))).thenAnswer(inv -> {
            Asset a = inv.getArgument(0);
            a.setId(UUID.randomUUID());
            return a;
        });

        AssetResponse response = assetService.create(request, admin, "127.0.0.1");

        assertThat(response.assetTag()).isEqualTo("AF-LAP-100");
        assertThat(response.status()).isEqualTo(AssetStatus.AVAILABLE);
        verify(auditLogService).record(any(), any(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    void shouldRejectDuplicateAssetTag() {
        AssetCreateRequest request = new AssetCreateRequest(
                "AF-LAP-100", "MacBook Pro", laptopCategory.getId(),
                "Apple", "M3 Pro", null, null, null, null, null, AssetCondition.NEW, null, null
        );

        when(assetRepository.existsByAssetTagIgnoreCase("AF-LAP-100")).thenReturn(true);

        assertThatThrownBy(() -> assetService.create(request, admin, "127.0.0.1"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void shouldRejectRetiringAssetWithActiveAssignment() {
        UUID assetId = UUID.randomUUID();
        Asset asset = new Asset();
        asset.setId(assetId);
        asset.setAssetTag("AF-LAP-001");
        asset.setStatus(AssetStatus.ASSIGNED);

        when(assetRepository.findByIdForUpdate(assetId)).thenReturn(Optional.of(asset));
        when(assignmentRepository.existsByAssetIdAndStatus(assetId, AssignmentStatus.ACTIVE)).thenReturn(true);

        assertThatThrownBy(() -> assetService.updateStatus(
                assetId, new AssetStatusUpdateRequest(AssetStatus.RETIRED, "End of life"), admin, "127.0.0.1"))
                .isInstanceOf(BusinessRuleException.class)
                .hasMessageContaining("active assignment");
    }

    @Test
    void shouldRejectDeletingAssetWithAssignmentHistory() {
        UUID assetId = UUID.randomUUID();
        Asset asset = new Asset();
        asset.setId(assetId);
        asset.setAssetTag("AF-LAP-001");

        when(assetRepository.findByIdForUpdate(assetId)).thenReturn(Optional.of(asset));
        when(assignmentRepository.existsByAssetId(assetId)).thenReturn(true);

        assertThatThrownBy(() -> assetService.delete(assetId, admin, "127.0.0.1"))
                .isInstanceOf(ConflictException.class)
                .hasMessageContaining("retire");
    }
}
