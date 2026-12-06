package com.assetflow.security;

import com.assetflow.config.AppProperties;
import com.assetflow.user.entity.Permission;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private JwtService jwtService;
    private UserPrincipal principal;

    @BeforeEach
    void setUp() {
        AppProperties properties = new AppProperties(
                new AppProperties.JwtProperties(
                        "test-jwt-secret-key-with-more-than-sixty-four-characters-for-hmac-signing",
                        900_000L,
                        604_800_000L,
                        "assetflow"
                ),
                new AppProperties.SecurityProperties(
                        "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=",
                        new AppProperties.CorsProperties(List.of("http://localhost:5173"), List.of("GET"), List.of("*"), true, 3600)
                ),
                new AppProperties.NotificationProperties(30, 30, 2)
        );
        jwtService = new JwtService(properties);
        jwtService.init();

        Permission perm = new Permission();
        perm.setId(UUID.randomUUID());
        perm.setCode("ASSET_READ");

        Role role = new Role();
        role.setId(UUID.randomUUID());
        role.setName(RoleName.IT_ADMIN);
        role.setPermissions(Set.of(perm));

        User user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername("it.admin");
        user.setEmail("it.admin@assetflow.local");
        user.setPasswordHash("hashed");
        user.setEmployeeId(UUID.randomUUID());
        user.setRoles(Set.of(role));
        principal = UserPrincipal.from(user);
    }

    @Test
    void shouldGenerateAndValidateAccessTokenWithExpectedClaims() {
        String token = jwtService.generateAccessToken(principal);

        Claims claims = jwtService.parseAndValidateAccessToken(token);

        assertThat(jwtService.extractUserId(claims)).isEqualTo(principal.getId());
        assertThat(claims.get("username", String.class)).isEqualTo("it.admin");
        assertThat(claims.get("employeeId", String.class)).isEqualTo(principal.getEmployeeId().toString());
        assertThat(claims.getIssuer()).isEqualTo("assetflow");
    }

    @Test
    void shouldRejectTamperedAccessToken() {
        String token = jwtService.generateAccessToken(principal);
        String tampered = token.substring(0, token.length() - 4) + "abcd";

        assertThatThrownBy(() -> jwtService.parseAndValidateAccessToken(tampered))
                .isInstanceOf(JwtException.class);
    }

    @Test
    void shouldRejectTooShortSecretOnInit() {
        AppProperties weakProps = new AppProperties(
                new AppProperties.JwtProperties("short-secret", 900_000L, 604_800_000L, "assetflow"),
                null,
                null
        );
        JwtService weakService = new JwtService(weakProps);

        assertThatThrownBy(weakService::init)
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("32 bytes");
    }

    @Test
    void shouldGenerateOpaqueRefreshTokensAndDeterministicSha256Hash() {
        String token1 = jwtService.generateOpaqueRefreshToken();
        String token2 = jwtService.generateOpaqueRefreshToken();

        assertThat(token1).isNotBlank().isNotEqualTo(token2);
        assertThat(jwtService.hashRefreshToken(token1))
                .hasSize(64)
                .isEqualTo(jwtService.hashRefreshToken(token1))
                .isNotEqualTo(jwtService.hashRefreshToken(token2));
    }
}
