import type { AuditLogResponse, PageResponse } from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export function createAuditLogService(client: ApiClient) {
  return {
    list: (params: { page?: number; size?: number; actionType?: string; entityType?: string; search?: string }) =>
      client
        .get<PageResponse<AuditLogResponse>>('/audit-logs', { params: cleanParams(params) })
        .then((r) => r.data),
  };
}
