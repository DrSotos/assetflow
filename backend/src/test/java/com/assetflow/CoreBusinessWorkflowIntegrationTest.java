package com.assetflow;

import com.assetflow.asset.repository.AssetCategoryRepository;
import com.assetflow.user.entity.Role;
import com.assetflow.user.entity.RoleName;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.RoleRepository;
import com.assetflow.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.Set;
import java.util.UUID;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Testcontainers
@ActiveProfiles("test")
class CoreBusinessWorkflowIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private RoleRepository roleRepository;
    @Autowired
    private AssetCategoryRepository categoryRepository;
    @Autowired
    private PasswordEncoder passwordEncoder;

    private String adminToken;

    @BeforeEach
    void setUp() throws Exception {
        if (!userRepository.existsByUsernameIgnoreCase("workflow.admin")) {
            Role superAdmin = roleRepository.findByName(RoleName.SUPER_ADMIN).orElseThrow();
            User user = new User();
            user.setUsername("workflow.admin");
            user.setEmail("workflow.admin@assetflow.local");
            user.setPasswordHash(passwordEncoder.encode("TestPass123!"));
            user.setEnabled(true);
            user.setLocked(false);
            user.setRoles(Set.of(superAdmin));
            userRepository.save(user);
        }

        MvcResult loginResult = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usernameOrEmail\":\"workflow.admin\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        adminToken = objectMapper.readTree(loginResult.getResponse().getContentAsString())
                .get("accessToken").asText();
    }

    @Test
    void shouldExecuteEndToEndAssetAssignmentReturnTransferAndLicenseCapacityFlow() throws Exception {
        String deptRes = mockMvc.perform(post("/api/v1/departments")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"INT_ENG\",\"name\":\"Integration Engineering\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String deptId = objectMapper.readTree(deptRes).get("id").asText();

        String emp1Id = createEmployee("INT-E1", "Alice", "Smith", "alice.int@assetflow.local", deptId);
        String emp2Id = createEmployee("INT-E2", "Bob", "Jones", "bob.int@assetflow.local", deptId);

        String laptopCatId = categoryRepository.findByCodeIgnoreCase("LAPTOP").orElseThrow().getId().toString();
        String assetRes = mockMvc.perform(post("/api/v1/assets")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "assetTag": "INT-LAP-001",
                                  "name": "Dell XPS 15",
                                  "categoryId": "%s",
                                  "manufacturer": "Dell",
                                  "model": "XPS 15",
                                  "condition": "NEW",
                                  "purchasePrice": 2100.00
                                }
                                """.formatted(laptopCatId)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String assetId = objectMapper.readTree(assetRes).get("id").asText();

        // Assign to Alice
        String assignRes = mockMvc.perform(post("/api/v1/assignments")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assetId\":\"" + assetId + "\",\"employeeId\":\"" + emp1Id + "\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andReturn().getResponse().getContentAsString();
        String assignId = objectMapper.readTree(assignRes).get("id").asText();

        String employeeToken = loginAsEmployee(emp1Id);
        mockMvc.perform(get("/api/v1/employees/" + emp1Id + "/assets")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(assetId));
        mockMvc.perform(get("/api/v1/employees/" + emp2Id + "/assignments")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + employeeToken))
                .andExpect(status().isForbidden());

        // Concurrent/duplicate assignment on already-assigned asset must fail with 422
        mockMvc.perform(post("/api/v1/assignments")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assetId\":\"" + assetId + "\",\"employeeId\":\"" + emp2Id + "\"}"))
                .andExpect(status().isUnprocessableEntity());

        // Transfer to Bob
        String transferRes = mockMvc.perform(post("/api/v1/assignments/" + assignId + "/transfer")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetEmployeeId\":\"" + emp2Id + "\",\"returnCondition\":\"EXCELLENT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.employeeId").value(emp2Id))
                .andReturn().getResponse().getContentAsString();
        String secondAssignId = objectMapper.readTree(transferRes).get("id").asText();

        // Verify asset assignment history preserves BOTH records
        mockMvc.perform(get("/api/v1/assets/" + assetId + "/assignments")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[?(@.id == '%s')].status", assignId).value(contains("TRANSFERRED")))
                .andExpect(jsonPath("$.content[?(@.status == 'ACTIVE')].employeeId").value(contains(emp2Id)));

        // Return from Bob
        mockMvc.perform(post("/api/v1/assignments/" + secondAssignId + "/return")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"returnCondition\":\"GOOD\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RETURNED"));

        mockMvc.perform(get("/api/v1/assignments/history")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[?(@.id == '%s')].status", assignId).value(contains("TRANSFERRED")))
                .andExpect(jsonPath("$.content[?(@.id == '%s')].status", secondAssignId).value(contains("RETURNED")));

        // Software license seat capacity enforcement
        String licRes = mockMvc.perform(post("/api/v1/licenses")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "softwareName": "Figma Pro",
                                  "softwareVendor": "Figma",
                                  "licenseKey": "FIG-1111-2222-3333",
                                  "licenseType": "SUBSCRIPTION",
                                  "totalPurchasedSeats": 1,
                                  "purchaseDate": "2026-01-01"
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String licId = objectMapper.readTree(licRes).get("id").asText();

        mockMvc.perform(post("/api/v1/licenses/" + licId + "/assign")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"employeeId\":\"" + emp1Id + "\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/licenses/" + licId + "/assign")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"employeeId\":\"" + emp2Id + "\"}"))
                .andExpect(status().isUnprocessableEntity());

        // Dashboard overview reflects real DB records
        mockMvc.perform(get("/api/v1/dashboard/overview")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalAssets").value(1))
                .andExpect(jsonPath("$.availableAssets").value(1))
                .andExpect(jsonPath("$.activeSoftwareLicenses").value(1));

        mockMvc.perform(get("/api/v1/reports/export").param("type", "ASSET_BREAKDOWN")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith("text/csv"))
                .andExpect(content().string(containsString("Category,Laptops,1")));
    }

    @Test
    void shouldReturnFieldErrorsForInvalidAssetInput() throws Exception {
        mockMvc.perform(post("/api/v1/assets")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("assetTag")))
                .andExpect(jsonPath("$.fieldErrors[*].field", hasItem("categoryId")));
    }

    private String loginAsEmployee(String employeeId) throws Exception {
        User user = new User();
        user.setUsername("workflow.employee");
        user.setEmail("workflow.employee@assetflow.local");
        user.setEmployeeId(UUID.fromString(employeeId));
        user.setPasswordHash(passwordEncoder.encode("TestPass123!"));
        user.setEnabled(true);
        user.setRoles(Set.of(roleRepository.findByName(RoleName.EMPLOYEE).orElseThrow()));
        userRepository.save(user);

        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usernameOrEmail\":\"workflow.employee\",\"password\":\"TestPass123!\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).path("accessToken").asText();
    }

    private String createEmployee(String code, String first, String last, String email, String deptId) throws Exception {
        String res = mockMvc.perform(post("/api/v1/employees")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "employeeCode": "%s",
                                  "firstName": "%s",
                                  "lastName": "%s",
                                  "workEmail": "%s",
                                  "jobTitle": "Engineer",
                                  "departmentId": "%s",
                                  "hireDate": "2025-01-15"
                                }
                                """.formatted(code, first, last, email, deptId)))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode node = objectMapper.readTree(res);
        return node.get("id").asText();
    }
}
