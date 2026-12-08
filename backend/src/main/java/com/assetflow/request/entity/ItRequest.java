package com.assetflow.request.entity;

import com.assetflow.asset.entity.Asset;
import com.assetflow.assignment.entity.AssetAssignment;
import com.assetflow.license.entity.LicenseAssignment;
import com.assetflow.common.entity.BaseAuditableEntity;
import com.assetflow.employee.entity.Employee;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "it_requests")
@Getter
@Setter
public class ItRequest extends BaseAuditableEntity {
    public enum Kind { PROBLEM, EQUIPMENT, SOFTWARE }
    public enum Status { PENDING, ACCEPTED, APPROVED, REJECTED, FULFILLED }

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id")
    private Employee employee;

    @Enumerated(EnumType.STRING)
    private Kind kind;

    @Enumerated(EnumType.STRING)
    private Status status;

    private String title;
    private String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "asset_id")
    private Asset asset;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "maintenance_id")
    private MaintenanceRecord maintenance;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "equipment_assignment_id")
    private AssetAssignment equipmentAssignment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "license_assignment_id")
    private LicenseAssignment licenseAssignment;

    private String decisionReason;
}
