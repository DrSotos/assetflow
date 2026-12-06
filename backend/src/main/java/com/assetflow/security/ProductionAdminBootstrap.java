package com.assetflow.security;

import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.RoleRepository;
import com.assetflow.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Set;

@Component
@Profile("production")
@ConditionalOnProperty(name = "ASSETFLOW_BOOTSTRAP_ADMIN_PASSWORD")
public class ProductionAdminBootstrap implements CommandLineRunner {

    private final JdbcTemplate jdbc;
    private final UserRepository users;
    private final RoleRepository roles;
    private final PasswordEncoder encoder;
    private final String email;
    private final String password;

    public ProductionAdminBootstrap(JdbcTemplate jdbc, UserRepository users, RoleRepository roles,
                                    PasswordEncoder encoder,
                                    @Value("${ASSETFLOW_BOOTSTRAP_ADMIN_EMAIL:}") String email,
                                    @Value("${ASSETFLOW_BOOTSTRAP_ADMIN_PASSWORD}") String password) {
        this.jdbc = jdbc;
        this.users = users;
        this.roles = roles;
        this.encoder = encoder;
        this.email = email.trim().toLowerCase(Locale.ROOT);
        this.password = password;
    }

    @Override
    @Transactional
    public void run(String... args) {
        // Serialize first-account creation across API instances starting together.
        jdbc.execute("SELECT pg_advisory_xact_lock(617234901)");
        if (users.count() > 0) {
            return;
        }
        if (!email.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+") || email.length() > 255) {
            throw new IllegalStateException("Set ASSETFLOW_BOOTSTRAP_ADMIN_EMAIL to a valid email address");
        }
        if (password.length() < 16 || password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new IllegalStateException("Set a bootstrap password of at least 16 characters and at most 72 UTF-8 bytes");
        }

        User admin = new User();
        admin.setUsername("admin");
        admin.setEmail(email);
        admin.setPasswordHash(encoder.encode(password));
        admin.setRoles(Set.of(roles.findByName(RoleName.SUPER_ADMIN).orElseThrow()));
        users.save(admin);
    }
}
