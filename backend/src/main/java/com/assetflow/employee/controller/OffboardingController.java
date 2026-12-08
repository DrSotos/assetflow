package com.assetflow.employee.controller;

import com.assetflow.common.dto.PageResponse;
import com.assetflow.employee.entity.DepartureType;
import com.assetflow.employee.service.OffboardingService;
import com.assetflow.employee.service.OffboardingService.Checklist;
import com.assetflow.employee.service.OffboardingService.HistoryEntry;
import com.assetflow.security.SecurityContextHelper;
import com.assetflow.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
public class OffboardingController {
    private final OffboardingService service;

    public record Schedule(@NotNull LocalDate departureDate, DepartureType departureType,
                           @Size(max = 2000) String notes) {}

    @GetMapping("/employees/{id}/offboarding")
    @PreAuthorize("hasAnyAuthority('OFFBOARDING_MANAGE', 'OFFBOARDING_QUEUE')")
    public Checklist review(@PathVariable UUID id, @AuthenticationPrincipal UserPrincipal actor) {
        return service.review(id, actor);
    }

    @GetMapping("/offboarding")
    @PreAuthorize("hasAuthority('OFFBOARDING_QUEUE')")
    public List<Checklist> queue() {
        return service.queue();
    }

    @GetMapping("/offboarding/history")
    @PreAuthorize("hasAnyAuthority('OFFBOARDING_MANAGE', 'OFFBOARDING_QUEUE')")
    public PageResponse<HistoryEntry> history(@RequestParam(required = false) UUID employeeId, Pageable pageable,
                                              @AuthenticationPrincipal UserPrincipal actor) {
        return service.history(employeeId, PageRequest.of(pageable.getPageNumber(), pageable.getPageSize()), actor);
    }

    @PostMapping("/employees/{id}/offboarding")
    @PreAuthorize("hasAuthority('OFFBOARDING_MANAGE')")
    public Checklist start(@PathVariable UUID id, @Valid @RequestBody Schedule request,
                           @AuthenticationPrincipal UserPrincipal actor, HttpServletRequest http) {
        return service.start(id, request.departureDate(), request.departureType(), request.notes(), actor,
                SecurityContextHelper.extractClientIp(http));
    }

    @PostMapping("/employees/{id}/offboarding/{offboardingId}/cancel")
    @PreAuthorize("hasAuthority('OFFBOARDING_MANAGE')")
    public Checklist cancel(@PathVariable UUID id, @PathVariable UUID offboardingId,
                            @AuthenticationPrincipal UserPrincipal actor, HttpServletRequest http) {
        return service.cancel(id, offboardingId, actor, SecurityContextHelper.extractClientIp(http));
    }
}
