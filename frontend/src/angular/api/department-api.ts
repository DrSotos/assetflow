import type { DepartmentResponse, PageResponse } from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export function createDepartmentService(client: ApiClient) {
  return {
    list: (params: { page?: number; size?: number; search?: string } = {}) =>
      client
        .get<PageResponse<DepartmentResponse>>('/departments', { params: cleanParams(params) })
        .then((r) => r.data),
    create: (payload: { code: string; name: string; description?: string | null; managerId?: string | null }) =>
      client.post<DepartmentResponse>('/departments', payload).then((r) => r.data),
    update: (id: string, payload: { code: string; name: string; description?: string | null; managerId?: string | null }) =>
      client.put<DepartmentResponse>(`/departments/${id}`, payload).then((r) => r.data),
  };
}
