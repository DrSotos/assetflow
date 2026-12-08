import type { PageResponse } from '@/types/api';
import type { ApiClient } from './api-client';

export type DepartureType = 'RESIGNATION' | 'DISMISSAL' | 'END_OF_CONTRACT' | 'OTHER';
export type OffboardingStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type OffboardingHistoryEntry = {
  id: string;
  employeeId: string;
  employeeName: string;
  departureDate: string;
  status: OffboardingStatus;
  closedAt: string;
  departureType?: DepartureType;
  notes?: string;
};

export type OffboardingChecklist = {
  employeeId: string;
  employeeName: string;
  id?: string;
  departureDate?: string;
  status?: OffboardingStatus;
  departureType?: DepartureType;
  notes?: string;
  departureDetailsSupported?: boolean;
  businessDate: string;
  cutoffAt?: string;
  cancelledAt?: string;
  completedAt?: string;
  account?: { username: string; enabled: boolean };
  equipment: { id: string; resourceId: string; label: string }[];
  licenses: { id: string; resourceId: string; label: string }[];
};

export function createOffboardingService(client: ApiClient) {
  return {
    review: (id: string) => client.get<OffboardingChecklist>(`/employees/${id}/offboarding`).then(r => r.data),
    queue: () => client.get<OffboardingChecklist[]>('/offboarding').then(r => r.data),
    history: (page: number, employeeId?: string) =>
      client.get<PageResponse<OffboardingHistoryEntry>>('/offboarding/history', {
        params: employeeId ? { page, employeeId } : { page },
      }).then(r => r.data),
    start: (id: string, departureDate: string, departureType: DepartureType, notes: string | null) =>
      client.post<OffboardingChecklist>(`/employees/${id}/offboarding`, { departureDate, departureType, notes }).then(r => r.data),
    cancel: (id: string, departureId: string) =>
      client.post<OffboardingChecklist>(`/employees/${id}/offboarding/${departureId}/cancel`).then(r => r.data),
  };
}
