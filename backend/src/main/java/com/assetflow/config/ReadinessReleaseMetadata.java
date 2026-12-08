package com.assetflow.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
public class ReadinessReleaseMetadata extends OncePerRequestFilter {
    private final String commit;
    private final String branch;

    public ReadinessReleaseMetadata(@Value("${RENDER_GIT_COMMIT:}") String commit,
                                    @Value("${RENDER_GIT_BRANCH:}") String branch) {
        this.commit = commit;
        this.branch = branch;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().equals(request.getContextPath() + "/actuator/health/readiness");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (commit.matches("[0-9a-f]{40}")) response.setHeader("X-AssetFlow-Commit", commit);
        if (branch.matches("[a-zA-Z0-9_./-]{1,120}")) response.setHeader("X-AssetFlow-Branch", branch);
        chain.doFilter(request, response);
    }
}
