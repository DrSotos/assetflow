package com.assetflow.planning.controller;

import com.assetflow.planning.dto.ResourcePlan;
import com.assetflow.planning.service.ResourcePlanningService;
import com.assetflow.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/resource-planning")
@PreAuthorize("hasAnyRole('SUPER_ADMIN', 'HR_MANAGER', 'IT_ADMIN')")
@RequiredArgsConstructor
public class ResourcePlanningController {
    private final ResourcePlanningService planning;

    @GetMapping
    public ResourcePlan plan(@RequestParam(required = false) UUID departmentId,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
                             @AuthenticationPrincipal UserPrincipal actor) {
        return planning.plan(departmentId, from, to, actor);
    }
}
