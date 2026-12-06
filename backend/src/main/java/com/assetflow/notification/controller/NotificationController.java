package com.assetflow.notification.controller;

import com.assetflow.common.dto.ApiMessageResponse;
import com.assetflow.common.dto.PageResponse;
import com.assetflow.notification.dto.NotificationResponse;
import com.assetflow.notification.service.NotificationService;
import com.assetflow.security.UserPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
@Tag(name = "Notifications", description = "User notification inbox and read tracking")
public class NotificationController {

    private final NotificationService notificationService;

    @GetMapping
    @Operation(summary = "List notifications for the authenticated user")
    public ResponseEntity<PageResponse<NotificationResponse>> listNotifications(
            @RequestParam(required = false) Boolean read,
            @PageableDefault(size = 20) Pageable pageable,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(notificationService.findForCurrentUser(currentUser, read, pageable));
    }

    @GetMapping("/unread-count")
    @Operation(summary = "Get unread notification count for the authenticated user")
    public ResponseEntity<Map<String, Long>> unreadCount(@AuthenticationPrincipal UserPrincipal currentUser) {
        return ResponseEntity.ok(Map.of("unreadCount", notificationService.countUnread(currentUser)));
    }

    @PatchMapping("/{id}/read")
    @Operation(summary = "Mark a notification as read")
    public ResponseEntity<NotificationResponse> markRead(
            @PathVariable UUID id,
            @AuthenticationPrincipal UserPrincipal currentUser
    ) {
        return ResponseEntity.ok(notificationService.markAsRead(id, currentUser));
    }

    @PatchMapping("/read-all")
    @Operation(summary = "Mark all notifications as read for the authenticated user")
    public ResponseEntity<ApiMessageResponse> markAllRead(@AuthenticationPrincipal UserPrincipal currentUser) {
        int updated = notificationService.markAllAsRead(currentUser);
        return ResponseEntity.ok(ApiMessageResponse.of("Marked " + updated + " notifications as read"));
    }
}
