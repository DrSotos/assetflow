import type { AssetCondition, AssignmentResponse, PageResponse } from '@/types/api';
import type { ApiClient } from './api-client';

export function createAssignmentService(client: ApiClient) {
  return {
    listAll: (page = 0, size = 20) =>
      client.get<PageResponse<AssignmentResponse>>('/assignments', { params: { page, size } }).then((r) => r.data),
    listActive: (page = 0, size = 20) =>
      client.get<PageResponse<AssignmentResponse>>('/assignments/active', { params: { page, size } }).then((r) => r.data),
    listOverdue: (page = 0, size = 20) =>
      client.get<PageResponse<AssignmentResponse>>('/assignments/overdue', { params: { page, size } }).then(r => r.data),
    extend: (id: string, expectedReturnDate: string, reason: string) =>
      client.post<AssignmentResponse>(`/assignments/${id}/extend`, { expectedReturnDate, reason }).then(r => r.data),
    listHistory: (page = 0, size = 20) =>
      client.get<PageResponse<AssignmentResponse>>('/assignments/history', { params: { page, size } }).then((r) => r.data),
    assign: (payload: {
      assetId: string;
      employeeId: string;
      assignmentDate?: string;
      expectedReturnDate?: string | null;
      assignmentNotes?: string | null;
    }) => client.post<AssignmentResponse>('/assignments', payload).then((r) => r.data),
    returnAsset: (
      id: string,
      payload: { actualReturnDate?: string; returnCondition: AssetCondition; returnNotes?: string | null }
    ) => client.post<AssignmentResponse>(`/assignments/${id}/return`, payload).then((r) => r.data),
    transfer: (
      id: string,
      payload: {
        targetEmployeeId: string;
        transferDate?: string;
        expectedReturnDate?: string | null;
        returnCondition?: AssetCondition;
        returnNotes?: string | null;
        assignmentNotes?: string | null;
      }
    ) => client.post<AssignmentResponse>(`/assignments/${id}/transfer`, payload).then((r) => r.data),
  };
}
