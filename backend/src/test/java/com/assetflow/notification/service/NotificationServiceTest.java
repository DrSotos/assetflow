package com.assetflow.notification.service;

import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.notification.dto.NotificationResponse;
import com.assetflow.notification.entity.Notification;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.notification.repository.NotificationRepository;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private NotificationService notificationService;

    private User recipient;
    private UserPrincipal recipientPrincipal;

    @BeforeEach
    void setUp() {
        Role role = new Role();
        role.setName(RoleName.IT_ADMIN);
        recipient = new User();
        recipient.setId(UUID.randomUUID());
        recipient.setUsername("it.admin");
        recipient.setEmail("it.admin@assetflow.local");
        recipient.setPasswordHash("x");
        recipient.setEnabled(true);
        recipient.setLocked(false);
        recipient.setRoles(Set.of(role));
        recipientPrincipal = UserPrincipal.from(recipient);
    }

    @Test
    void shouldPreventDuplicateNotificationWhenDedupKeyAlreadyExists() {
        when(userRepository.findDistinctByEnabledTrueAndLockedFalseAndRolesNameIn(Set.of(RoleName.IT_ADMIN)))
                .thenReturn(List.of(recipient));
        when(notificationRepository.existsByRecipientUserIdAndDedupKey(recipient.getId(), "DEDUP-1"))
                .thenReturn(true);

        notificationService.notifyRoles(
                Set.of(RoleName.IT_ADMIN),
                NotificationType.WARRANTY_EXPIRING,
                "Warranty Expiring",
                "Details",
                "ASSET",
                UUID.randomUUID(),
                "DEDUP-1"
        );

        verify(notificationRepository, never()).save(any());
    }

    @Test
    void shouldMarkNotificationAsReadForOwnerOnly() {
        UUID notifId = UUID.randomUUID();
        Notification notification = new Notification();
        notification.setId(notifId);
        notification.setRecipientUser(recipient);
        notification.setTitle("Asset Assigned");
        notification.setMessage("Assigned laptop");
        notification.setType(NotificationType.ASSET_ASSIGNED);
        notification.setRead(false);
        notification.setCreatedAt(Instant.now());

        when(notificationRepository.findByIdAndRecipientUserId(notifId, recipient.getId()))
                .thenReturn(Optional.of(notification));

        NotificationResponse response = notificationService.markAsRead(notifId, recipientPrincipal);

        assertThat(response.read()).isTrue();
        assertThat(response.readAt()).isNotNull();
        verify(notificationRepository).save(notification);
    }

    @Test
    void shouldThrowNotFoundWhenMarkingAnotherUsersNotification() {
        UUID notifId = UUID.randomUUID();
        when(notificationRepository.findByIdAndRecipientUserId(notifId, recipient.getId()))
                .thenReturn(Optional.empty());

        assertThatThrownBy(() -> notificationService.markAsRead(notifId, recipientPrincipal))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
