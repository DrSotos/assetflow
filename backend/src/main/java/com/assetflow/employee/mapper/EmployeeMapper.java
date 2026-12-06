package com.assetflow.employee.mapper;

import com.assetflow.employee.dto.EmployeeResponse;
import com.assetflow.employee.entity.Employee;
import org.springframework.stereotype.Component;

@Component
public class EmployeeMapper {

    public EmployeeResponse toResponse(Employee employee, long assignedAssetCount) {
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
                employee.getEmploymentStatus(),
                employee.getHireDate(),
                employee.getTerminatedAt(),
                assignedAssetCount,
                employee.getCreatedAt(),
                employee.getUpdatedAt()
        );
    }
}
