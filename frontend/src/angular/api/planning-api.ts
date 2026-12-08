import type { RoleName } from '@/types/api';
import { cleanParams, type ApiClient } from './api-client';

export const planningRoles: RoleName[] = ['SUPER_ADMIN', 'HR_MANAGER', 'IT_ADMIN'];

export interface ResourcePlan {
  asOf: string;
  from: string;
  to: string;
  workforce?: { current: number; active: number; onLeave: number; inactive: number; all: number; openOffboardings?: number };
  scheduledDepartures?: { id: string; employeeId: string; employeeName: string; date: string }[];
  resources?: {
    sharedAvailability?: { equipment: number; softwareSeats: number };
    expectedReleases: {
      id: string; type: 'EQUIPMENT' | 'SOFTWARE'; label: string; date: string;
      source: 'EXPECTED_RETURN' | 'SCHEDULED_DEPARTURE';
    }[];
    demand: { pendingEquipment: number; approvedEquipment: number; pendingSoftware: number; approvedSoftware: number };
  };
}

export function createPlanningService(client: ApiClient) {
  return {
    get: (params: { departmentId?: string; from?: string; to?: string }) =>
      client.get<ResourcePlan>('/resource-planning', { params: cleanParams(params) }).then(response => response.data),
  };
}
