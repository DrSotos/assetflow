package com.assetflow.employee.entity;

public enum WorkforceView {
    CURRENT, ACTIVE, ON_LEAVE, INACTIVE, ALL;

    public static WorkforceView fromStatus(EmploymentStatus status) {
        return status == null ? ALL : valueOf(status.name());
    }
}
