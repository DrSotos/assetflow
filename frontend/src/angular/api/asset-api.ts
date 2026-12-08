import type {
  AssetCategoryResponse, AssetCondition, AssetResponse, AssetStatus, AssignmentResponse, MaintenanceResponse, PageResponse,
} from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export interface AssetListParams {
  page?: number;
  size?: number;
  sort?: string;
  search?: string;
  category?: string;
  status?: AssetStatus | '';
  condition?: AssetCondition | '';
  departmentId?: string;
  locationId?: string;
}

export interface AssetPayload {
  assetTag: string;
  name: string;
  categoryId: string;
  manufacturer: string;
  model: string;
  serialNumber?: string | null;
  purchaseDate?: string | null;
  purchasePrice?: number | null;
  warrantyExpirationDate?: string | null;
  supplier?: string | null;
  condition: AssetCondition;
  locationId?: string | null;
  notes?: string | null;
}

export function createAssetService(client: ApiClient) {
  return {
    getCategories: () => client.get<AssetCategoryResponse[]>('/asset-categories').then((r) => r.data),
    list: (params: AssetListParams) =>
      client
        .get<PageResponse<AssetResponse>>('/assets', { params: cleanParams(params) })
        .then((r) => r.data),
    getById: (id: string) => client.get<AssetResponse>(`/assets/${id}`).then((r) => r.data),
    create: (payload: AssetPayload) => client.post<AssetResponse>('/assets', payload).then((r) => r.data),
    update: (id: string, payload: AssetPayload) =>
      client.put<AssetResponse>(`/assets/${id}`, payload).then((r) => r.data),
    updateStatus: (id: string, status: AssetStatus, reason?: string) =>
      client.patch<AssetResponse>(`/assets/${id}/status`, { status, reason }).then((r) => r.data),
    remove: (id: string) => client.delete(`/assets/${id}`),
    getAssignments: (id: string, page = 0, size = 20) =>
      client
        .get<PageResponse<AssignmentResponse>>(`/assets/${id}/assignments`, { params: { page, size } })
        .then((r) => r.data),
    getMaintenance: (id: string, page = 0, size = 20) =>
      client
        .get<PageResponse<MaintenanceResponse>>(`/assets/${id}/maintenance`, { params: { page, size } })
        .then((r) => r.data),
    exportCsv: (params: AssetListParams) =>
      client
        .get<Blob>('/assets/export', { params: cleanParams(params), responseType: 'blob' })
        .then((r) => r.data),
  };
}
