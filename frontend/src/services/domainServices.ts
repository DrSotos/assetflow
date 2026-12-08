import { apiClient, AUTH_REQUEST_TIMEOUT_MS } from './apiClient';
import type {
  AssetCategoryResponse,
  AssetCondition,
  AssetResponse,
  AssetStatisticsResponse,
  AssetStatus,
  AssignmentResponse,
  AssignmentStatisticsResponse,
  AuditLogResponse,
  AuthResponse,
  AuthUserSummary,
  DashboardOverviewResponse,
  DepartmentResponse,
  EmployeeResponse,
  EmploymentStatus,
  LicenseAssignmentResponse,
  LicenseStatus,
  LicenseType,
  LocationResponse,
  MaintenancePriority,
  MaintenanceResponse,
  MaintenanceStatus,
  NotificationResponse,
  PageResponse,
  ReportSummaryResponse,
  RoleName,
  RoleResponse,
  SoftwareLicenseResponse,
  UserResponse,
} from '@/types/api';

export const authService = {
  login: (usernameOrEmail: string, password: string) =>
    apiClient.post<AuthResponse>('/auth/login', { usernameOrEmail, password }, {
      timeout: AUTH_REQUEST_TIMEOUT_MS,
    }).then((r) => r.data),
  logout: (refreshToken: string) =>
    apiClient.post('/auth/logout', { refreshToken }).then((r) => r.data),
  me: () => apiClient.get<AuthUserSummary>('/auth/me').then((r) => r.data),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiClient.post('/auth/change-password', { currentPassword, newPassword }).then((r) => r.data),
};

export const dashboardService = {
  getOverview: () => apiClient.get<DashboardOverviewResponse>('/dashboard/overview').then((r) => r.data),
  getAssetStats: () => apiClient.get<AssetStatisticsResponse>('/dashboard/asset-statistics').then((r) => r.data),
  getAssignmentStats: () =>
    apiClient.get<AssignmentStatisticsResponse>('/dashboard/assignment-statistics').then((r) => r.data),
};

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

export const assetService = {
  getCategories: () => apiClient.get<AssetCategoryResponse[]>('/asset-categories').then((r) => r.data),
  list: (params: AssetListParams) =>
    apiClient
      .get<PageResponse<AssetResponse>>('/assets', { params: cleanParams(params) })
      .then((r) => r.data),
  getById: (id: string) => apiClient.get<AssetResponse>(`/assets/${id}`).then((r) => r.data),
  create: (payload: AssetPayload) => apiClient.post<AssetResponse>('/assets', payload).then((r) => r.data),
  update: (id: string, payload: AssetPayload) =>
    apiClient.put<AssetResponse>(`/assets/${id}`, payload).then((r) => r.data),
  updateStatus: (id: string, status: AssetStatus, reason?: string) =>
    apiClient.patch<AssetResponse>(`/assets/${id}/status`, { status, reason }).then((r) => r.data),
  remove: (id: string) => apiClient.delete(`/assets/${id}`),
  getAssignments: (id: string, page = 0, size = 20) =>
    apiClient
      .get<PageResponse<AssignmentResponse>>(`/assets/${id}/assignments`, { params: { page, size } })
      .then((r) => r.data),
  getMaintenance: (id: string, page = 0, size = 20) =>
    apiClient
      .get<PageResponse<MaintenanceResponse>>(`/assets/${id}/maintenance`, { params: { page, size } })
      .then((r) => r.data),
  exportCsv: (params: AssetListParams) =>
    apiClient
      .get<Blob>('/assets/export', { params: cleanParams(params), responseType: 'blob' })
      .then((r) => r.data),
};

export interface EmployeePayload {
  employeeCode: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  phoneNumber?: string | null;
  jobTitle: string;
  departmentId: string;
  officeLocationId?: string | null;
  employmentStatus?: EmploymentStatus;
  hireDate: string;
}

export const employeeService = {
  list: (params: { page?: number; size?: number; search?: string; departmentId?: string; status?: EmploymentStatus | ''; assignable?: boolean }) =>
    apiClient
      .get<PageResponse<EmployeeResponse>>('/employees', { params: cleanParams(params) })
      .then((r) => r.data),
  getById: (id: string) => apiClient.get<EmployeeResponse>(`/employees/${id}`).then((r) => r.data),
  create: (payload: EmployeePayload) => apiClient.post<EmployeeResponse>('/employees', payload).then((r) => r.data),
  update: (id: string, payload: EmployeePayload) =>
    apiClient.put<EmployeeResponse>(`/employees/${id}`, payload).then((r) => r.data),
  updateStatus: (id: string, status: EmploymentStatus, terminatedAt?: string | null) =>
    apiClient.patch<EmployeeResponse>(`/employees/${id}/status`, { status, terminatedAt }).then((r) => r.data),
  getAssets: (id: string) => apiClient.get<AssetResponse[]>(`/employees/${id}/assets`).then((r) => r.data),
  getAssignments: (id: string, page = 0, size = 20) =>
    apiClient
      .get<PageResponse<AssignmentResponse>>(`/employees/${id}/assignments`, { params: { page, size } })
      .then((r) => r.data),
  getLicenses: (id: string, page = 0, size = 20) =>
    apiClient
      .get<PageResponse<LicenseAssignmentResponse>>(`/employees/${id}/licenses`, { params: { page, size } })
      .then((r) => r.data),
};

export const assignmentService = {
  listAll: (page = 0, size = 20) =>
    apiClient.get<PageResponse<AssignmentResponse>>('/assignments', { params: { page, size } }).then((r) => r.data),
  listActive: (page = 0, size = 20) =>
    apiClient.get<PageResponse<AssignmentResponse>>('/assignments/active', { params: { page, size } }).then((r) => r.data),
  listOverdue: (page = 0, size = 20) =>
    apiClient.get<PageResponse<AssignmentResponse>>('/assignments/overdue', { params: { page, size } }).then(r => r.data),
  extend: (id: string, expectedReturnDate: string, reason: string) =>
    apiClient.post<AssignmentResponse>(`/assignments/${id}/extend`, { expectedReturnDate, reason }).then(r => r.data),
  listHistory: (page = 0, size = 20) =>
    apiClient.get<PageResponse<AssignmentResponse>>('/assignments/history', { params: { page, size } }).then((r) => r.data),
  assign: (payload: {
    assetId: string;
    employeeId: string;
    assignmentDate?: string;
    expectedReturnDate?: string | null;
    assignmentNotes?: string | null;
  }) => apiClient.post<AssignmentResponse>('/assignments', payload).then((r) => r.data),
  returnAsset: (
    id: string,
    payload: { actualReturnDate?: string; returnCondition: AssetCondition; returnNotes?: string | null }
  ) => apiClient.post<AssignmentResponse>(`/assignments/${id}/return`, payload).then((r) => r.data),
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
  ) => apiClient.post<AssignmentResponse>(`/assignments/${id}/transfer`, payload).then((r) => r.data),
};

export const maintenanceService = {
  technicians: (search: string, page: number) =>
    apiClient.get<PageResponse<{ id: string; username: string }>>('/maintenance/technicians', { params: { search, page } }).then(r => r.data),
  getById: (id: string) => apiClient.get<MaintenanceResponse>(`/maintenance/${id}`).then((r) => r.data),
  list: (params: {
    page?: number;
    size?: number;
    status?: MaintenanceStatus | '';
    priority?: MaintenancePriority | '';
    assetId?: string;
  }) =>
    apiClient
      .get<PageResponse<MaintenanceResponse>>('/maintenance', { params: cleanParams(params) })
      .then((r) => r.data),
  create: (payload: {
    assetId: string;
    issueTitle: string;
    issueDescription: string;
    priority: MaintenancePriority;
    reportedDate?: string;
    assignedTechnicianId?: string | null;
    repairProvider?: string | null;
    repairCost?: number | null;
  }) => apiClient.post<MaintenanceResponse>('/maintenance', payload).then((r) => r.data),
  update: (
    id: string,
    payload: {
      issueTitle: string;
      issueDescription: string;
      priority: MaintenancePriority;
      assignedTechnicianId?: string | null;
      startDate?: string | null;
      repairProvider?: string | null;
      repairCost?: number | null;
      resolutionNotes?: string | null;
    }
  ) => apiClient.put<MaintenanceResponse>(`/maintenance/${id}`, payload).then((r) => r.data),
  updateStatus: (id: string, status: MaintenanceStatus) =>
    apiClient.patch<MaintenanceResponse>(`/maintenance/${id}/status`, { status }).then((r) => r.data),
  complete: (
    id: string,
    payload: {
      completionDate?: string;
      repairCost?: number | null;
      postRepairCondition: AssetCondition;
      resolutionNotes?: string | null;
    }
  ) => apiClient.post<MaintenanceResponse>(`/maintenance/${id}/complete`, payload).then((r) => r.data),
};

export const licenseService = {
  list: (params: { page?: number; size?: number; search?: string; status?: LicenseStatus | ''; licenseType?: LicenseType | ''; available?: boolean }) =>
    apiClient
      .get<PageResponse<SoftwareLicenseResponse>>('/licenses', { params: cleanParams(params) })
      .then((r) => r.data),
  getById: (id: string) => apiClient.get<SoftwareLicenseResponse>(`/licenses/${id}`).then((r) => r.data),
  create: (payload: {
    softwareName: string;
    softwareVendor: string;
    licenseKey?: string | null;
    licenseType: LicenseType;
    totalPurchasedSeats: number;
    purchaseDate: string;
    expirationDate?: string | null;
    renewalCost?: number | null;
    status?: LicenseStatus;
    notes?: string | null;
  }) => apiClient.post<SoftwareLicenseResponse>('/licenses', payload).then((r) => r.data),
  update: (
    id: string,
    payload: {
      softwareName: string;
      softwareVendor: string;
      licenseKey?: string | null;
      licenseType: LicenseType;
      totalPurchasedSeats: number;
      purchaseDate: string;
      expirationDate?: string | null;
      renewalCost?: number | null;
      status?: LicenseStatus;
      notes?: string | null;
    }
  ) => apiClient.put<SoftwareLicenseResponse>(`/licenses/${id}`, payload).then((r) => r.data),
  assign: (id: string, employeeId: string, notes?: string) =>
    apiClient.post<LicenseAssignmentResponse>(`/licenses/${id}/assign`, { employeeId, notes }).then((r) => r.data),
  revoke: (id: string, employeeId: string) =>
    apiClient.post<LicenseAssignmentResponse>(`/licenses/${id}/revoke`, { employeeId }).then((r) => r.data),
  getEligibleEmployees: (id: string, search: string, page: number) =>
    apiClient.get<PageResponse<{ id: string; label: string }>>(`/licenses/${id}/eligible-employees`, {
      params: cleanParams({ search, page }),
    }).then((r) => r.data),
  getAssignments: (id: string, page = 0, size = 20) =>
    apiClient
      .get<PageResponse<LicenseAssignmentResponse>>(`/licenses/${id}/assignments`, { params: { page, size } })
      .then((r) => r.data),
};

export const departmentService = {
  list: (params: { page?: number; size?: number; search?: string } = {}) =>
    apiClient
      .get<PageResponse<DepartmentResponse>>('/departments', { params: cleanParams(params) })
      .then((r) => r.data),
  create: (payload: { code: string; name: string; description?: string | null; managerId?: string | null }) =>
    apiClient.post<DepartmentResponse>('/departments', payload).then((r) => r.data),
  update: (id: string, payload: { code: string; name: string; description?: string | null; managerId?: string | null }) =>
    apiClient.put<DepartmentResponse>(`/departments/${id}`, payload).then((r) => r.data),
};

export const locationService = {
  list: (params: { page?: number; size?: number; search?: string } = {}) =>
    apiClient
      .get<PageResponse<LocationResponse>>('/locations', { params: cleanParams(params) })
      .then((r) => r.data),
  create: (payload: {
    name: string;
    building?: string | null;
    floor?: string | null;
    officeAddress?: string | null;
    description?: string | null;
  }) => apiClient.post<LocationResponse>('/locations', payload).then((r) => r.data),
  update: (
    id: string,
    payload: {
      name: string;
      building?: string | null;
      floor?: string | null;
      officeAddress?: string | null;
      description?: string | null;
    }
  ) => apiClient.put<LocationResponse>(`/locations/${id}`, payload).then((r) => r.data),
};

export const reportService = {
  getSummary: (params: { category?: string; departmentId?: string; expirationDays?: number }) =>
    apiClient.get<ReportSummaryResponse>('/reports/summary', { params: cleanParams(params) }).then((r) => r.data),
  exportCsv: (type: string, expirationDays = 30) =>
    apiClient
      .get<Blob>('/reports/export', { params: { type, expirationDays }, responseType: 'blob' })
      .then((r) => r.data),
};

export const auditLogService = {
  list: (params: { page?: number; size?: number; actionType?: string; entityType?: string; search?: string }) =>
    apiClient
      .get<PageResponse<AuditLogResponse>>('/audit-logs', { params: cleanParams(params) })
      .then((r) => r.data),
};

export const notificationService = {
  list: (page = 0, size = 15) =>
    apiClient.get<PageResponse<NotificationResponse>>('/notifications', { params: { page, size } }).then((r) => r.data),
  unreadCount: () => apiClient.get<{ unreadCount: number }>('/notifications/unread-count').then((r) => r.data.unreadCount),
  markRead: (id: string) => apiClient.patch<NotificationResponse>(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => apiClient.patch('/notifications/read-all').then((r) => r.data),
};

export const userService = {
  list: (params: { page?: number; size?: number; search?: string; role?: RoleName | '' }) =>
    apiClient.get<PageResponse<UserResponse>>('/users', { params: cleanParams(params) }).then((r) => r.data),
  create: (payload: {
    username: string;
    email: string;
    password: string;
    employeeId?: string | null;
    roles: RoleName[];
    enabled: boolean;
  }) => apiClient.post<UserResponse>('/users', payload).then((r) => r.data),
  update: (
    id: string,
    payload: { email: string; employeeId?: string | null; enabled: boolean; locked: boolean; roles: RoleName[] }
  ) => apiClient.put<UserResponse>(`/users/${id}`, payload).then((r) => r.data),
  resetPassword: (id: string, newPassword: string) =>
    apiClient.patch(`/users/${id}/password`, { newPassword }).then((r) => r.data),
  getPermissions: () => apiClient.get<{ code: string; description: string }[]>('/permissions').then(r => r.data),
  getRoles: () => apiClient.get<RoleResponse[]>('/roles').then((r) => r.data),
};

function cleanParams<T extends object>(obj: T): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== '' && v !== null && v !== undefined) {
      result[k] = v;
    }
  }
  return result;
}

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

export const offboardingService = {
  review: (id: string) => apiClient.get<OffboardingChecklist>(`/employees/${id}/offboarding`).then(r => r.data),
  queue: () => apiClient.get<OffboardingChecklist[]>('/offboarding').then(r => r.data),
  start: (id: string, departureDate: string) => apiClient.post(`/employees/${id}/offboarding`, { departureDate }),
  cancel: (id: string, departureId: string) => apiClient.post(`/employees/${id}/offboarding/${departureId}/cancel`),
};

export type ItRequestStatus = 'PENDING' | 'ACCEPTED' | 'APPROVED' | 'REJECTED' | 'FULFILLED';
export type ResourceKind = 'EQUIPMENT' | 'SOFTWARE';

export type ItRequest = {
  id: string;
  employeeId: string;
  employeeName: string;
  kind: 'PROBLEM' | ResourceKind;
  status: ItRequestStatus;
  title: string;
  description: string;
  assetId?: string;
  assetTag?: string;
  maintenanceId?: string;
  maintenanceStatus?: MaintenanceStatus;
  decisionReason?: string;
  fulfilledWith?: string;
  createdAt: string;
};

export const requestService = {
  list: (page: number, status: ItRequestStatus | '') =>
    apiClient.get<PageResponse<ItRequest>>('/requests', { params: cleanParams({ page, status }) }).then(r => r.data),
  get: (id: string) => apiClient.get<ItRequest>(`/requests/${id}`).then(r => r.data),
  report: (payload: { assetId: string; title: string; description: string }) =>
    apiClient.post<ItRequest>('/requests/problems', payload).then(r => r.data),
  resource: (payload: { kind: ResourceKind; title: string; description: string }) =>
    apiClient.post<ItRequest>('/requests/resources', payload).then(r => r.data),
  fulfill: (id: string, payload: { resourceId: string; expectedReturnDate?: string | null; notes?: string | null }) =>
    apiClient.post<ItRequest>(`/requests/${id}/fulfill`, payload).then(r => r.data),
  decide: (id: string, accepted: boolean, reason?: string | null) =>
    apiClient.post<ItRequest>(`/requests/${id}/decision`, { accepted, reason }).then(r => r.data),
};
