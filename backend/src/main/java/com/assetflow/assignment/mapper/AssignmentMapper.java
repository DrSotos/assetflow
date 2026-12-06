package com.assetflow.assignment.mapper;

import com.assetflow.assignment.dto.AssignmentResponse;
import com.assetflow.assignment.entity.AssetAssignment;
import org.springframework.stereotype.Component;

@Component
public class AssignmentMapper {

    public AssignmentResponse toResponse(AssetAssignment a) {
        return new AssignmentResponse(
                a.getId(),
                a.getAsset().getId(),
                a.getAsset().getAssetTag(),
                a.getAsset().getName(),
                a.getAsset().getCategory().getName(),
                a.getEmployee().getId(),
                a.getEmployee().getEmployeeCode(),
                a.getEmployee().getFullName(),
                a.getEmployee().getDepartment().getName(),
                a.getAssignedByUser().getId(),
                a.getAssignedByUser().getUsername(),
                a.getReturnedByUser() != null ? a.getReturnedByUser().getId() : null,
                a.getReturnedByUser() != null ? a.getReturnedByUser().getUsername() : null,
                a.getAssignmentDate(),
                a.getExpectedReturnDate(),
                a.getActualReturnDate(),
                a.getStatus(),
                a.getAssignmentNotes(),
                a.getReturnCondition(),
                a.getReturnNotes(),
                a.getCreatedAt(),
                a.getUpdatedAt()
        );
    }
}
