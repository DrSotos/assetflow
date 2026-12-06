package com.assetflow.notification.service;

import com.assetflow.common.dto.PageResponse;
import com.assetflow.exception.ResourceNotFoundException;
import com.assetflow.notification.dto.NotificationResponse;
import com.assetflow.notification.entity.Notification;
import com.assetflow.notification.entity.NotificationType;
import com.assetflow.notification.repository.NotificationRepository;
import com.assetflow.security.UserPrincipal;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    @Transactional(readOnly = true)
    public PageResponse<NotificationResponse> findForCurrentUser(
            UserPrincipal currentUser,
            Boolean read,
            Pageable pageable
    ) {
        Page<Notification> page = (read == null)
                ? notificationRepository.findByRecipientUserIdOrderByCreatedAtDesc(currentUser.getId(), pageable)
                : notificationRepository.findByRecipientUserIdAndReadOrderByCreatedAtDesc(
                        currentUser.getId(), read, pageable);
        return PageResponse.from(page, this::toResponse);
    }

    @Transactional(readOnly = true)
    public long countUnread(UserPrincipal currentUser) {
        return notificationRepository.countByRecipientUserIdAndReadFalse(currentUser.getId());
    }

    @Transactional
    public NotificationResponse markAsRead(UUID notificationId, UserPrincipal currentUser) {
        Notification notification = notificationRepository
                .findByIdAndRecipientUserId(notificationId, currentUser.getId())
                .orElseThrow(() -> new ResourceNotFoundException("Notification", notificationId));

        if (!notification.isRead()) {
            notification.setRead(true);
            notification.setReadAt(Instant.now());
            notificationRepository.save(notification);
        }
        return toResponse(notification);
    }

    @Transactional
    public int markAllAsRead(UserPrincipal currentUser) {
        return notificationRepository.markAllReadForUser(currentUser.getId(), Instant.now());
    }

    @Transactional
    public void notifyEmployeeIfLinked(
            UUID employeeId,
            NotificationType type,
            String title,
            String message,
            String relatedEntityType,
            UUID relatedEntityId
    ) {
        userRepository.findByEmployeeId(employeeId).ifPresent(user -> {
            if (user.isEnabled() && !user.isLocked()) {
                createIfNotDuplicate(user, type, title, message, relatedEntityType, relatedEntityId, null);
            }
        });
    }

    @Transactional
    public void notifyRoles(
            Set<RoleName> roles,
            NotificationType type,
            String title,
            String message,
            String relatedEntityType,
            UUID relatedEntityId,
            String dedupKey
    ) {
        List<User> recipients = userRepository.findDistinctByEnabledTrueAndLockedFalseAndRolesNameIn(roles);
        for (User recipient : recipients) {
            createIfNotDuplicate(recipient, type, title, message, relatedEntityType, relatedEntityId, dedupKey);
        }
    }

    @Transactional
    public void notifyUser(
            User recipient,
            NotificationType type,
            String title,
            String message,
            String relatedEntityType,
            UUID relatedEntityId,
            String dedupKey
    ) {
        createIfNotDuplicate(recipient, type, title, message, relatedEntityType, relatedEntityId, dedupKey);
    }

    private void createIfNotDuplicate(
            User recipient,
            NotificationType type,
            String title,
            String message,
            String relatedEntityType,
            UUID relatedEntityId,
            String dedupKey
    ) {
        if (dedupKey != null
                && notificationRepository.existsByRecipientUserIdAndDedupKey(recipient.getId(), dedupKey)) {
            return;
        }
        Notification notification = new Notification();
        notification.setRecipientUser(recipient);
        notification.setType(type);
        notification.setTitle(title);
        notification.setMessage(message);
        notification.setRelatedEntityType(relatedEntityType);
        notification.setRelatedEntityId(relatedEntityId);
        notification.setDedupKey(dedupKey);
        notificationRepository.save(notification);
    }

    private NotificationResponse toResponse(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getTitle(),
                n.getMessage(),
                n.getType(),
                n.getRelatedEntityType(),
                n.getRelatedEntityId(),
                n.isRead(),
                n.getReadAt(),
                n.getCreatedAt()
        );
    }
}
