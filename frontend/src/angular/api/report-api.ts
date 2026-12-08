import type { ReportSummaryResponse } from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export function createReportService(client: ApiClient) {
  return {
    getSummary: (params: { category?: string; departmentId?: string; expirationDays?: number }) =>
      client.get<ReportSummaryResponse>('/reports/summary', { params: cleanParams(params) }).then((r) => r.data),
    exportCsv: (type: string, expirationDays = 30) =>
      client
        .get<Blob>('/reports/export', { params: { type, expirationDays }, responseType: 'blob' })
        .then((r) => r.data),
  };
}
