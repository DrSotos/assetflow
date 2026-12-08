import type { ApiClient } from './api-client';

export type OffboardingChecklist = {
  employeeId: string;
  employeeName: string;
  id?: string;
  departureDate?: string;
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
    start: (id: string, departureDate: string) => client.post(`/employees/${id}/offboarding`, { departureDate }),
    cancel: (id: string, departureId: string) => client.post(`/employees/${id}/offboarding/${departureId}/cancel`),
  };
}
