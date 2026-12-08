package com.assetflow.employee.mapper;

import com.assetflow.employee.dto.EmployeeResponse;
import com.assetflow.employee.entity.Employee;
import com.assetflow.employee.entity.EmploymentStatus;
import org.springframework.stereotype.Component;

import java.time.LocalDate;

@Component
public class EmployeeMapper {

    public EmployeeResponse toResponse(Employee employee, long assignedAssetCount) {
        return toResponse(employee, assignedAssetCount, null);
    }

    public EmployeeResponse toResponse(Employee employee, long assignedAssetCount, LocalDate effectiveDeparture) {
        return new EmployeeResponse(
                employee.getId(),
                employee.getEmployeeCode(),
                employee.getFirstName(),
                employee.getLastName(),
                employee.getFullName(),
                employee.getWorkEmail(),
                employee.getPhoneNumber(),
                employee.getJobTitle(),
                employee.getDepartment().getId(),
                employee.getDepartment().getName(),
                employee.getOfficeLocation() != null ? employee.getOfficeLocation().getId() : null,
                employee.getOfficeLocation() != null ? employee.getOfficeLocation().getName() : null,
                effectiveDeparture == null ? employee.getEmploymentStatus() : EmploymentStatus.INACTIVE,
                employee.getHireDate(),
                effectiveDeparture == null ? employee.getTerminatedAt() : effectiveDeparture,
                assignedAssetCount,
                employee.getCreatedAt(),
                employee.getUpdatedAt()
        );
    }
}
