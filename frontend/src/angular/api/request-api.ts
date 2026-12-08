import type { MaintenanceStatus, PageResponse } from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export type ItRequestStatus = 'PENDING' | 'ACCEPTED' | 'APPROVED' | 'REJECTED' | 'FULFILLED';
export type ResourceKind = 'EQUIPMENT' | 'SOFTWARE';

export type ItRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  kind: 'PROBLEM' | ResourceKind;
  status: ItRequestStatus;
  title: string;
  description: string;
  assetId?: string;
  assetTag?: string;
  maintenanceId?: string;
  maintenanceStatus?: MaintenanceStatus;
  decisionReason?: string;
  fulfilledWith?: string;
  createdAt: string;
};

export function createRequestService(client: ApiClient) {
  return {
    list: (page: number, status: ItRequestStatus | '') =>
      client.get<PageResponse<ItRequest>>('/requests', { params: cleanParams({ page, status }) }).then(r => r.data),
    get: (id: string) => client.get<ItRequest>(`/requests/${id}`).then(r => r.data),
    report: (payload: { assetId: string; title: string; description: string }) =>
      client.post<ItRequest>('/requests/problems', payload).then(r => r.data),
    resource: (payload: { kind: ResourceKind; title: string; description: string }) =>
      client.post<ItRequest>('/requests/resources', payload).then(r => r.data),
    fulfill: (id: string, payload: { resourceId: string; expectedReturnDate?: string | null; notes?: string | null }) =>
      client.post<ItRequest>(`/requests/${id}/fulfill`, payload).then(r => r.data),
    decide: (id: string, accepted: boolean, reason?: string | null) =>
      client.post<ItRequest>(`/requests/${id}/decision`, { accepted, reason }).then(r => r.data),
  };
}
