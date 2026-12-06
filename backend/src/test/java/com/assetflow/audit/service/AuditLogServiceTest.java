package com.assetflow.audit.service;

import com.assetflow.audit.dto.AuditLogResponse;
import com.assetflow.audit.entity.AuditLog;
import com.assetflow.audit.repository.AuditLogRepository;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.exception.ResourceNotFoundException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuditLogServiceTest {

    @Mock
    private AuditLogRepository auditLogRepository;

    @InjectMocks
    private AuditLogService auditLogService;

    @Test
    void shouldPersistAuditEntryWithBeforeAndAfterSnapshots() {
        UUID actorId = UUID.randomUUID();
        UUID entityId = UUID.randomUUID();

        auditLogService.record(
                actorId, "admin", "ASSET_UPDATED", "ASSET", entityId,
                "Updated asset tag",
                Map.of("status", "AVAILABLE"),
                Map.of("status", "RETIRED"),
                "10.0.0.5"
        );

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).save(captor.capture());

        AuditLog saved = captor.getValue();
        assertThat(saved.getActorUserId()).isEqualTo(actorId);
        assertThat(saved.getActorUsername()).isEqualTo("admin");
        assertThat(saved.getActionType()).isEqualTo("ASSET_UPDATED");
        assertThat(saved.getOldValues()).containsEntry("status", "AVAILABLE");
        assertThat(saved.getNewValues()).containsEntry("status", "RETIRED");
        assertThat(saved.getIpAddress()).isEqualTo("10.0.0.5");
    }

    @Test
    void shouldDefaultNullActorUsernameToSystemForSecurityEvents() {
        auditLogService.recordSecurityEvent(null, null, "AUTH_LOGIN_FAILED", "Bad login", "192.168.1.2");

        ArgumentCaptor<AuditLog> captor = ArgumentCaptor.forClass(AuditLog.class);
        verify(auditLogRepository).save(captor.capture());
        assertThat(captor.getValue().getActorUsername()).isEqualTo("SYSTEM");
        assertThat(captor.getValue().getEntityType()).isEqualTo("AUTH");
    }

    @Test
    @SuppressWarnings("unchecked")
    void shouldFindFilteredAuditLogs() {
        AuditLog entry = new AuditLog();
        entry.setId(UUID.randomUUID());
        entry.setActorUsername("admin");
        entry.setActionType("ASSET_CREATED");
        entry.setEntityType("ASSET");
        entry.setDescription("Created asset");
        entry.setCreatedAt(Instant.now());

        when(auditLogRepository.findAll(any(Specification.class), any(PageRequest.class)))
                .thenReturn(new PageImpl<>(List.of(entry)));

        PageResponse<AuditLogResponse> result = auditLogService.findAll(
                "ASSET_CREATED", "ASSET", null, null, null, null, PageRequest.of(0, 20));

        assertThat(result.content()).hasSize(1);
        assertThat(result.content().getFirst().actionType()).isEqualTo("ASSET_CREATED");
    }

    @Test
    void shouldThrowNotFoundWhenAuditLogMissing() {
        UUID id = UUID.randomUUID();
        when(auditLogRepository.findById(id)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> auditLogService.findById(id))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
