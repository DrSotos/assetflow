import type {
  LicenseAssignmentResponse, LicenseStatus, LicenseType, PageResponse, SoftwareLicenseResponse,
} from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

interface LicensePayload {
  softwareName: string;
  softwareVendor: string;
  licenseKey?: string | null;
  licenseType: LicenseType;
  totalPurchasedSeats: number;
  purchaseDate: string;
  expirationDate?: string | null;
  renewalCost?: number | null;
  status?: LicenseStatus;
  notes?: string | null;
}

export function createLicenseService(client: ApiClient) {
  return {
    list: (params: { page?: number; size?: number; search?: string; status?: LicenseStatus | ''; licenseType?: LicenseType | ''; available?: boolean }) =>
      client
        .get<PageResponse<SoftwareLicenseResponse>>('/licenses', { params: cleanParams(params) })
        .then((r) => r.data),
    getById: (id: string) => client.get<SoftwareLicenseResponse>(`/licenses/${id}`).then((r) => r.data),
    create: (payload: LicensePayload) => client.post<SoftwareLicenseResponse>('/licenses', payload).then((r) => r.data),
    update: (
      id: string,
      payload: LicensePayload
    ) => client.put<SoftwareLicenseResponse>(`/licenses/${id}`, payload).then((r) => r.data),
    assign: (id: string, employeeId: string, notes?: string) =>
      client.post<LicenseAssignmentResponse>(`/licenses/${id}/assign`, { employeeId, notes }).then((r) => r.data),
    revoke: (id: string, employeeId: string) =>
      client.post<LicenseAssignmentResponse>(`/licenses/${id}/revoke`, { employeeId }).then((r) => r.data),
    getEligibleEmployees: (id: string, search: string, page: number) =>
      client.get<PageResponse<{ id: string; label: string }>>(`/licenses/${id}/eligible-employees`, {
        params: cleanParams({ search, page }),
      }).then((r) => r.data),
    getAssignments: (id: string, page = 0, size = 20) =>
      client
        .get<PageResponse<LicenseAssignmentResponse>>(`/licenses/${id}/assignments`, { params: { page, size } })
        .then((r) => r.data),
  };
}
