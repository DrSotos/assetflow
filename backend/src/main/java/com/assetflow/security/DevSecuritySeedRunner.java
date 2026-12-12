package com.assetflow.security;

import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.RoleRepository;
import com.assetflow.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.Set;

/**
 * Seeds default RBAC accounts strictly in the local 'dev' profile when no users exist.
 */
@Slf4j
@Component
@Profile("dev")
@Order(1)
@RequiredArgsConstructor
public class DevSecuritySeedRunner implements CommandLineRunner {

    @Value("${ASSETFLOW_DEMO_PASSWORD:}")
    private String demoPassword;

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.count() > 0) {
            return;
        }

        if (demoPassword.isBlank()) {
            throw new IllegalStateException("Set ASSETFLOW_DEMO_PASSWORD to seed a new development database");
        }

        createSeedUser("admin", "admin@assetflow.local", RoleName.SUPER_ADMIN);
        createSeedUser("it.admin", "it.admin@assetflow.local", RoleName.IT_ADMIN);
        createSeedUser("tech", "tech@assetflow.local", RoleName.IT_TECHNICIAN);
        createSeedUser("hr", "hr@assetflow.local", RoleName.HR_MANAGER);
        createSeedUser("employee", "employee@assetflow.local", RoleName.EMPLOYEE);

        log.info("Seeded 5 default development users for 'dev' profile");
    }

    private void createSeedUser(String username, String email, RoleName roleName) {
        Role role = roleRepository.findByName(roleName)
                .orElseThrow(() -> new IllegalStateException("Missing seeded role: " + roleName));
        User user = new User();
        user.setUsername(username);
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(demoPassword));
        user.setEnabled(true);
        user.setLocked(false);
        user.setRoles(Set.of(role));
        userRepository.save(user);
    }
}
