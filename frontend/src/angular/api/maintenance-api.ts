import type {
  AssetCondition, MaintenancePriority, MaintenanceResponse, MaintenanceStatus, PageResponse,
} from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export function createMaintenanceService(client: ApiClient) {
  return {
    technicians: (search: string, page: number) =>
      client.get<PageResponse<{ id: string; username: string }>>('/maintenance/technicians', { params: { search, page } }).then(r => r.data),
    getById: (id: string) => client.get<MaintenanceResponse>(`/maintenance/${id}`).then((r) => r.data),
    list: (params: {
      page?: number;
      size?: number;
      status?: MaintenanceStatus | '';
      priority?: MaintenancePriority | '';
      assetId?: string;
    }) =>
      client
        .get<PageResponse<MaintenanceResponse>>('/maintenance', { params: cleanParams(params) })
        .then((r) => r.data),
    create: (payload: {
      assetId: string;
      issueTitle: string;
      issueDescription: string;
      priority: MaintenancePriority;
      reportedDate?: string;
      assignedTechnicianId?: string | null;
      repairProvider?: string | null;
      repairCost?: number | null;
    }) => client.post<MaintenanceResponse>('/maintenance', payload).then((r) => r.data),
    update: (
      id: string,
      payload: {
        issueTitle: string;
        issueDescription: string;
        priority: MaintenancePriority;
        assignedTechnicianId?: string | null;
        startDate?: string | null;
        repairProvider?: string | null;
        repairCost?: number | null;
        resolutionNotes?: string | null;
      }
    ) => client.put<MaintenanceResponse>(`/maintenance/${id}`, payload).then((r) => r.data),
    updateStatus: (id: string, status: MaintenanceStatus) =>
      client.patch<MaintenanceResponse>(`/maintenance/${id}/status`, { status }).then((r) => r.data),
    complete: (
      id: string,
      payload: {
        completionDate?: string;
        repairCost?: number | null;
        postRepairCondition: AssetCondition;
        resolutionNotes?: string | null;
      }
    ) => client.post<MaintenanceResponse>(`/maintenance/${id}/complete`, payload).then((r) => r.data),
  };
}
