import type {
  AssetStatisticsResponse, AssignmentStatisticsResponse, DashboardOverviewResponse,
} from '@/types/api';
import type { ApiClient } from './api-client';

export function createDashboardService(client: ApiClient) {
  return {
    getOverview: () => client.get<DashboardOverviewResponse>('/dashboard/overview').then((r) => r.data),
    getAssetStats: () => client.get<AssetStatisticsResponse>('/dashboard/asset-statistics').then((r) => r.data),
    getAssignmentStats: () =>
      client.get<AssignmentStatisticsResponse>('/dashboard/assignment-statistics').then((r) => r.data),
  };
}
