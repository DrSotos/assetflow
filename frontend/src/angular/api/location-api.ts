import type { LocationResponse, PageResponse } from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export function createLocationService(client: ApiClient) {
  return {
    list: (params: { page?: number; size?: number; search?: string } = {}) =>
      client
        .get<PageResponse<LocationResponse>>('/locations', { params: cleanParams(params) })
        .then((r) => r.data),
    create: (payload: {
      name: string;
      building?: string | null;
      floor?: string | null;
      officeAddress?: string | null;
      description?: string | null;
    }) => client.post<LocationResponse>('/locations', payload).then((r) => r.data),
    update: (
      id: string,
      payload: {
        name: string;
        building?: string | null;
        floor?: string | null;
        officeAddress?: string | null;
        description?: string | null;
      }
    ) => client.put<LocationResponse>(`/locations/${id}`, payload).then((r) => r.data),
  };
}
