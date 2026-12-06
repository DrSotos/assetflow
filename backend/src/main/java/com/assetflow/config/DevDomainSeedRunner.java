package com.assetflow.config;

import com.assetflow.asset.entity.Asset;
import com.assetflow.asset.entity.AssetCategory;
import com.assetflow.asset.entity.AssetCondition;
import com.assetflow.asset.entity.AssetStatus;
import com.assetflow.asset.repository.AssetCategoryRepository;
import com.assetflow.asset.repository.AssetRepository;
import com.assetflow.assignment.entity.AssetAssignment;
import com.assetflow.assignment.entity.AssignmentStatus;
import com.assetflow.assignment.repository.AssetAssignmentRepository;
import com.assetflow.common.crypto.AesGcmEncryptionService;
import com.assetflow.department.entity.Department;
import com.assetflow.department.repository.DepartmentRepository;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import com.assetflow.employee.repository.EmployeeRepository;
import com.assetflow.license.entity.LicenseAssignment;
import com.assetflow.license.entity.LicenseAssignmentStatus;
import com.assetflow.license.entity.LicenseStatus;
import com.assetflow.license.entity.LicenseType;
import com.assetflow.license.entity.SoftwareLicense;
import com.assetflow.license.repository.LicenseAssignmentRepository;
import com.assetflow.license.repository.SoftwareLicenseRepository;
import com.assetflow.location.entity.Location;
import com.assetflow.location.repository.LocationRepository;
import com.assetflow.maintenance.entity.MaintenancePriority;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import com.assetflow.maintenance.entity.MaintenanceStatus;
import com.assetflow.maintenance.repository.MaintenanceRepository;
import com.assetflow.user.entity.User;
import com.assetflow.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Seeds realistic sample ITAM records strictly in the local 'dev' profile when empty.
 */
@Slf4j
@Component
@Profile("dev")
@Order(2)
@RequiredArgsConstructor
public class DevDomainSeedRunner implements CommandLineRunner {

    private final DepartmentRepository departmentRepository;
    private final LocationRepository locationRepository;
    private final EmployeeRepository employeeRepository;
    private final AssetCategoryRepository categoryRepository;
    private final AssetRepository assetRepository;
    private final AssetAssignmentRepository assignmentRepository;
    private final MaintenanceRepository maintenanceRepository;
    private final SoftwareLicenseRepository licenseRepository;
    private final LicenseAssignmentRepository licenseAssignmentRepository;
    private final UserRepository userRepository;
    private final AesGcmEncryptionService encryptionService;

    @Override
    @Transactional
    public void run(String... args) {
        if (departmentRepository.count() > 0) {
            return;
        }

        Location hq = createLocation("Athens HQ - Floor 3", "HQ Tower", "3rd", "120 Kifisias Ave, Athens");
        Location lab = createLocation("Server & NOC Room", "HQ Tower", "B1", "120 Kifisias Ave, Athens");
        Location remote = createLocation("Remote / Home Office", "Distributed", "N/A", "Remote");

        Department engineering = createDepartment("ENG", "Engineering", "Software & Platform Engineering");
        Department itOps = createDepartment("IT", "IT Operations", "Infrastructure & Security Operations");
        Department hr = createDepartment("HR", "People & HR", "Human Resources & Talent");

        Employee emp1 = createEmployee("EMP-1001", "Elena", "Papadopoulou", "elena.p@assetflow.local",
                "Senior Backend Engineer", engineering, hq, LocalDate.now().minusYears(2));
        Employee emp2 = createEmployee("EMP-1002", "Nikos", "Georgiou", "nikos.g@assetflow.local",
                "Site Reliability Engineer", itOps, hq, LocalDate.now().minusYears(1));
        Employee emp3 = createEmployee("EMP-1003", "Maria", "Kosta", "maria.k@assetflow.local",
                "HR Business Partner", hr, remote, LocalDate.now().minusMonths(8));

        engineering.setManager(emp1);
        itOps.setManager(emp2);
        hr.setManager(emp3);
        departmentRepository.save(engineering);
        departmentRepository.save(itOps);
        departmentRepository.save(hr);

        userRepository.findWithRolesAndPermissionsByUsernameIgnoreCase("employee")
                .ifPresent(u -> {
                    u.setEmployeeId(emp1.getId());
                    userRepository.save(u);
                });

        User adminUser = userRepository.findWithRolesAndPermissionsByUsernameIgnoreCase("admin").orElseThrow();
        User techUser = userRepository.findWithRolesAndPermissionsByUsernameIgnoreCase("tech").orElse(adminUser);

        AssetCategory laptopCat = categoryRepository.findByCodeIgnoreCase("LAPTOP").orElseThrow();
        AssetCategory monitorCat = categoryRepository.findByCodeIgnoreCase("MONITOR").orElseThrow();
        AssetCategory serverCat = categoryRepository.findByCodeIgnoreCase("SERVER").orElseThrow();
        AssetCategory phoneCat = categoryRepository.findByCodeIgnoreCase("SMARTPHONE").orElseThrow();

        Asset laptop1 = createAsset("AF-LAP-001", "MacBook Pro 16 M3", laptopCat, "Apple", "MacBook Pro 16",
                "SN-MBP-001", LocalDate.now().minusMonths(10), new BigDecimal("3199.00"),
                LocalDate.now().plusMonths(14), AssetCondition.EXCELLENT, AssetStatus.ASSIGNED, hq, emp1);

        Asset laptop2 = createAsset("AF-LAP-002", "ThinkPad X1 Carbon Gen 12", laptopCat, "Lenovo", "X1 Carbon",
                "SN-TPX-002", LocalDate.now().minusMonths(4), new BigDecimal("2150.00"),
                LocalDate.now().plusDays(20), AssetCondition.NEW, AssetStatus.AVAILABLE, hq, null);

        Asset monitor1 = createAsset("AF-MON-001", "Dell UltraSharp 27 4K", monitorCat, "Dell", "U2723QE",
                "SN-DEL-003", LocalDate.now().minusMonths(15), new BigDecimal("680.00"),
                LocalDate.now().plusMonths(9), AssetCondition.GOOD, AssetStatus.IN_REPAIR, hq, null);

        createAsset("AF-SRV-001", "PowerEdge R750 Rack Server", serverCat, "Dell", "PowerEdge R750",
                "SN-SRV-004", LocalDate.now().minusYears(2), new BigDecimal("7400.00"),
                LocalDate.now().plusDays(15), AssetCondition.GOOD, AssetStatus.AVAILABLE, lab, null);

        createAsset("AF-PHN-001", "iPhone 15 Pro", phoneCat, "Apple", "iPhone 15 Pro",
                "SN-IPH-005", LocalDate.now().minusMonths(3), new BigDecimal("1199.00"),
                LocalDate.now().plusMonths(9), AssetCondition.NEW, AssetStatus.ASSIGNED, hq, emp3);

        AssetAssignment activeAssign = new AssetAssignment();
        activeAssign.setAsset(laptop1);
        activeAssign.setEmployee(emp1);
        activeAssign.setAssignedByUser(adminUser);
        activeAssign.setAssignmentDate(LocalDate.now().minusMonths(9));
        activeAssign.setStatus(AssignmentStatus.ACTIVE);
        activeAssign.setAssignmentNotes("Primary engineering workstation");
        assignmentRepository.save(activeAssign);

        MaintenanceRecord maint = new MaintenanceRecord();
        maint.setAsset(monitor1);
        maint.setIssueTitle("USB-C DisplayPort intermittent flicker");
        maint.setIssueDescription("Monitor loses signal intermittently when connected via USB-C PD.");
        maint.setReportedByUser(adminUser);
        maint.setAssignedTechnician(techUser);
        maint.setReportedDate(LocalDate.now().minusDays(3));
        maint.setStartDate(LocalDate.now().minusDays(2));
        maint.setStatus(MaintenanceStatus.IN_PROGRESS);
        maint.setPriority(MaintenancePriority.MEDIUM);
        maint.setRepairProvider("Dell Authorized Service");
        maintenanceRepository.save(maint);

        SoftwareLicense jetbrains = createLicense("JetBrains All Products Pack", "JetBrains",
                "JB-DEV-9988-7766-5544", LicenseType.SUBSCRIPTION, 10, 1,
                LocalDate.now().minusMonths(11), LocalDate.now().plusDays(18), new BigDecimal("2490.00"));
        createLicense("Microsoft 365 E3", "Microsoft",
                "MS-365E3-4433-2211-0099", LicenseType.ENTERPRISE, 50, 0,
                LocalDate.now().minusMonths(6), LocalDate.now().plusMonths(6), new BigDecimal("18000.00"));

        LicenseAssignment la = new LicenseAssignment();
        la.setLicense(jetbrains);
        la.setEmployee(emp1);
        la.setAssignedByUser(adminUser);
        la.setAssignedAt(Instant.now());
        la.setStatus(LicenseAssignmentStatus.ACTIVE);
        licenseAssignmentRepository.save(la);

        log.info("Seeded sample dev ITAM data (departments, locations, employees, assets, licenses)");
    }

    private Location createLocation(String name, String building, String floor, String address) {
        Location l = new Location();
        l.setName(name);
        l.setBuilding(building);
        l.setFloor(floor);
        l.setOfficeAddress(address);
        return locationRepository.save(l);
    }

    private Department createDepartment(String code, String name, String desc) {
        Department d = new Department();
        d.setCode(code);
        d.setName(name);
        d.setDescription(desc);
        return departmentRepository.save(d);
    }

    private Employee createEmployee(String code, String first, String last, String email,
                                    String title, Department dept, Location loc, LocalDate hireDate) {
        Employee e = new Employee();
        e.setEmployeeCode(code);
        e.setFirstName(first);
        e.setLastName(last);
        e.setWorkEmail(email);
        e.setJobTitle(title);
        e.setDepartment(dept);
        e.setOfficeLocation(loc);
        e.setEmploymentStatus(EmploymentStatus.ACTIVE);
        e.setHireDate(hireDate);
        return employeeRepository.save(e);
    }

    private Asset createAsset(String tag, String name, AssetCategory category, String mfg, String model,
                              String serial, LocalDate purchaseDate, BigDecimal price, LocalDate warranty,
                              AssetCondition condition, AssetStatus status, Location loc, Employee emp) {
        Asset a = new Asset();
        a.setAssetTag(tag);
        a.setName(name);
        a.setCategory(category);
        a.setManufacturer(mfg);
        a.setModel(model);
        a.setSerialNumber(serial);
        a.setPurchaseDate(purchaseDate);
        a.setPurchasePrice(price);
        a.setWarrantyExpirationDate(warranty);
        a.setCondition(condition);
        a.setStatus(status);
        a.setLocation(loc);
        a.setCurrentEmployee(emp);
        return assetRepository.save(a);
    }

    private SoftwareLicense createLicense(String name, String vendor, String rawKey, LicenseType type,
                                          int seats, int allocated, LocalDate purchase, LocalDate expiry,
                                          BigDecimal cost) {
        SoftwareLicense l = new SoftwareLicense();
        l.setSoftwareName(name);
        l.setSoftwareVendor(vendor);
        l.setEncryptedLicenseKey(encryptionService.encrypt(rawKey));
        l.setLicenseKeyLast4(rawKey.substring(rawKey.length() - 4));
        l.setLicenseType(type);
        l.setTotalPurchasedSeats(seats);
        l.setAllocatedSeats(allocated);
        l.setPurchaseDate(purchase);
        l.setExpirationDate(expiry);
        l.setRenewalCost(cost);
        l.setStatus(LicenseStatus.ACTIVE);
        return licenseRepository.save(l);
    }
}
