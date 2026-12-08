import type {
  AssetResponse, AssignmentResponse, EmployeeResponse, EmploymentStatus, LicenseAssignmentResponse, PageResponse,
} from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export type WorkforceView = 'CURRENT' | EmploymentStatus | 'ALL';

export interface EmployeePayload {
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  phoneNumber?: string | null;
  jobTitle: string;
  departmentId: string;
  officeLocationId?: string | null;
  employmentStatus?: EmploymentStatus;
  hireDate: string;
}

export function createEmployeeService(client: ApiClient) {
  return {
    list: (params: { page?: number; size?: number; search?: string; departmentId?: string; status?: EmploymentStatus | '';
      assignable?: boolean; openOffboarding?: boolean; workforce?: WorkforceView }) =>
      client
        .get<PageResponse<EmployeeResponse>>('/employees', { params: cleanParams(params) })
        .then((r) => r.data),
    getById: (id: string) => client.get<EmployeeResponse>(`/employees/${id}`).then((r) => r.data),
    create: (payload: EmployeePayload) => client.post<EmployeeResponse>('/employees', payload).then((r) => r.data),
    update: (id: string, payload: EmployeePayload) =>
      client.put<EmployeeResponse>(`/employees/${id}`, payload).then((r) => r.data),
    updateStatus: (id: string, status: EmploymentStatus, terminatedAt?: string | null) =>
      client.patch<EmployeeResponse>(`/employees/${id}/status`, { status, terminatedAt }).then((r) => r.data),
    getAssets: (id: string) => client.get<AssetResponse[]>(`/employees/${id}/assets`).then((r) => r.data),
    getAssignments: (id: string, page = 0, size = 20) =>
      client
        .get<PageResponse<AssignmentResponse>>(`/employees/${id}/assignments`, { params: { page, size } })
        .then((r) => r.data),
    getLicenses: (id: string, page = 0, size = 20) =>
      client
        .get<PageResponse<LicenseAssignmentResponse>>(`/employees/${id}/licenses`, { params: { page, size } })
        .then((r) => r.data),
  };
}
