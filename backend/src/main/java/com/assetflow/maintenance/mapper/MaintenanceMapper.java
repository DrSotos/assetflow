package com.assetflow.maintenance.mapper;

import com.assetflow.maintenance.dto.MaintenanceResponse;
import com.assetflow.maintenance.entity.MaintenanceRecord;
import org.springframework.stereotype.Component;

@Component
public class MaintenanceMapper {

    public MaintenanceResponse toResponse(MaintenanceRecord record) {
        return new MaintenanceResponse(
                record.getId(),
                record.getAsset().getId(),
                record.getAsset().getAssetTag(),
                record.getAsset().getName(),
                record.getIssueTitle(),
                record.getIssueDescription(),
                record.getReportedByUser().getId(),
                record.getReportedByUser().getUsername(),
                record.getAssignedTechnician() != null ? record.getAssignedTechnician().getId() : null,
                record.getAssignedTechnician() != null ? record.getAssignedTechnician().getUsername() : null,
                record.getReportedDate(),
                record.getStartDate(),
                record.getCompletionDate(),
                record.getStatus(),
                record.getPriority(),
                record.getRepairCost(),
                record.getRepairProvider(),
                record.getResolutionNotes(),
                record.getPostRepairCondition(),
                record.getCreatedAt(),
                record.getUpdatedAt()
        );
    }
}
