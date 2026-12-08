package com.assetflow.request.entity;

import com.assetflow.asset.entity.Asset;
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
    public enum Kind { PROBLEM }
    public enum Status { PENDING, ACCEPTED, REJECTED }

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

    private String decisionReason;
}
