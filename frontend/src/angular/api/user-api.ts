import type { PageResponse, RoleName, RoleResponse, UserResponse } from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export function createUserService(client: ApiClient) {
  return {
    list: (params: { page?: number; size?: number; search?: string; role?: RoleName | '' }) =>
      client.get<PageResponse<UserResponse>>('/users', { params: cleanParams(params) }).then((r) => r.data),
    linkableEmployees: (search: string, page: number, userId?: string) =>
      client.get<PageResponse<{ id: string; label: string }>>('/users/linkable-employees', {
        params: cleanParams({ search, page, userId }),
      }).then(r => r.data),
    create: (payload: {
      username: string;
      email: string;
      password: string;
      employeeId?: string | null;
      roles: RoleName[];
      enabled: boolean;
    }) => client.post<UserResponse>('/users', payload).then((r) => r.data),
    update: (
      id: string,
      payload: { email: string; employeeId?: string | null; enabled: boolean; locked: boolean; roles: RoleName[] }
    ) => client.put<UserResponse>(`/users/${id}`, payload).then((r) => r.data),
    resetPassword: (id: string, newPassword: string) =>
      client.patch(`/users/${id}/password`, { newPassword }).then((r) => r.data),
    getPermissions: () => client.get<{ code: string; description: string }[]>('/permissions').then(r => r.data),
    getRoles: () => client.get<RoleResponse[]>('/roles').then((r) => r.data),
  };
}
