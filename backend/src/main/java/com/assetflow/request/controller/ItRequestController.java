package com.assetflow.request.controller;

import com.assetflow.common.dto.PageResponse;
import com.assetflow.request.entity.ItRequest.Kind;
import com.assetflow.request.entity.ItRequest.Status;
import com.assetflow.request.service.ItRequestService;
import com.assetflow.request.service.ItRequestService.Response;
import com.assetflow.security.SecurityContextHelper;
import com.assetflow.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/requests")
@RequiredArgsConstructor
public class ItRequestController {
    private final ItRequestService service;

    public record Report(@NotNull UUID assetId, @NotBlank @Size(max = 200) String title,
                         @NotBlank @Size(max = 5000) String description) {}
    public record ResourceRequest(@NotNull Kind kind, @NotBlank @Size(max = 200) String title,
                                  @NotBlank @Size(max = 5000) String description) {}
    public record Fulfillment(@NotNull UUID resourceId, LocalDate expectedReturnDate, @Size(max = 1000) String notes) {}
    public record Decision(@NotNull Boolean accepted, @Size(max = 1000) String reason) {}

    @GetMapping
    @PreAuthorize("hasAuthority('REQUEST_READ')")
    public PageResponse<Response> list(@RequestParam(required = false) Status status,
            @PageableDefault(size = 20, sort = {"createdAt", "id"}, direction = Sort.Direction.DESC) Pageable pageable, @AuthenticationPrincipal UserPrincipal actor) {
        return service.list(status, pageable, actor);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('REQUEST_READ')")
    public Response get(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal actor) {
        return service.get(id, actor);
    }

    @PostMapping("/problems")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('REQUEST_SUBMIT')")
    public Response report(@Valid @RequestBody Report report, @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest http) {
        return service.report(report.assetId(), report.title(), report.description(), actor,
                SecurityContextHelper.extractClientIp(http));
    }

    @PostMapping("/resources")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('REQUEST_SUBMIT')")
    public Response requestResource(@Valid @RequestBody ResourceRequest request, @AuthenticationPrincipal UserPrincipal actor,
            HttpServletRequest http) {
        return service.requestResource(request.kind(), request.title(), request.description(), actor,
                SecurityContextHelper.extractClientIp(http));
    }

    @PostMapping("/{id}/fulfill")
    @PreAuthorize("hasAuthority('REQUEST_TRIAGE')")
    public Response fulfill(@PathVariable UUID id, @Valid @RequestBody Fulfillment fulfillment,
            @AuthenticationPrincipal UserPrincipal actor, HttpServletRequest http) {
        return service.fulfill(id, fulfillment.resourceId(), fulfillment.expectedReturnDate(), fulfillment.notes(), actor,
                SecurityContextHelper.extractClientIp(http));
    }

    @PostMapping("/{id}/decision")
    @PreAuthorize("hasAuthority('REQUEST_TRIAGE')")
    public Response decide(@PathVariable UUID id, @Valid @RequestBody Decision request,
            @AuthenticationPrincipal UserPrincipal actor, HttpServletRequest http) {
        return service.decide(id, request.accepted(), request.reason(), actor, SecurityContextHelper.extractClientIp(http));
    }
}
