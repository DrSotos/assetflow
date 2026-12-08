export type RoleName =
  | 'SUPER_ADMIN'
  | 'IT_ADMIN'
  | 'IT_TECHNICIAN'
  | 'HR_MANAGER'
  | 'EMPLOYEE';

export type AssetStatus = 'AVAILABLE' | 'ASSIGNED' | 'IN_REPAIR' | 'RETIRED' | 'LOST';
export type AssetCondition = 'NEW' | 'EXCELLENT' | 'GOOD' | 'FAIR' | 'DAMAGED';
export type EmploymentStatus = 'ACTIVE' | 'INACTIVE' | 'ON_LEAVE';
export type AssignmentStatus = 'ACTIVE' | 'RETURNED' | 'TRANSFERRED' | 'CANCELLED';
export type MaintenanceStatus = 'REPORTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type MaintenancePriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type LicenseType =
  | 'SUBSCRIPTION'
  | 'PERPETUAL'
  | 'ENTERPRISE'
  | 'NAMED_USER'
  | 'DEVICE_BASED';
export type LicenseStatus = 'ACTIVE' | 'EXPIRED' | 'SUSPENDED' | 'CANCELLED';
export type LicenseAssignmentStatus = 'ACTIVE' | 'REVOKED';
export type NotificationType =
  | 'ASSET_ASSIGNED'
  | 'ASSET_RETURNED'
  | 'ASSIGNMENT_OVERDUE'
  | 'IT_REQUEST_SUBMITTED'
  | 'IT_REQUEST_UPDATED'
  | 'MAINTENANCE_REQUESTED'
  | 'MAINTENANCE_COMPLETED'
  | 'WARRANTY_EXPIRING'
  | 'LICENSE_EXPIRING'
  | 'LICENSE_LOW_SEATS';

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface ApiErrorResponse {
  timestamp: string;
  status: number;
  error: string;
  code: string;
  message: string;
  path: string;
  fieldErrors?: { field: string; message: string }[];
}

export interface AuthUserSummary {
  id: string;
  username: string;
  email: string;
  employeeId: string | null;
  roles: RoleName[];
  permissions: string[];
  lastLoginAt: string | null;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresInSeconds: number;
  user: AuthUserSummary;
}

export interface UserResponse {
  id: string;
  username: string;
  email: string;
  employeeId: string | null;
  enabled: boolean;
  locked: boolean;
  lastLoginAt: string | null;
  roles: RoleName[];
  createdAt: string;
  updatedAt: string;
}

export interface RoleResponse {
  id: string;
  name: RoleName;
  description: string | null;
  permissions: string[];
}

export interface LocationResponse {
  id: string;
  name: string;
  building: string | null;
  floor: string | null;
  officeAddress: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentResponse {
  id: string;
  code: string;
  name: string;
  description: string | null;
  managerId: string | null;
  managerName: string | null;
  employeeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeResponse {
  id: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  workEmail: string;
  phoneNumber: string | null;
  jobTitle: string;
  departmentId: string;
  departmentName: string;
  officeLocationId: string | null;
  officeLocationName: string | null;
  employmentStatus: EmploymentStatus;
  hireDate: string;
  terminatedAt: string | null;
  assignedAssetCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AssetCategoryResponse {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

export interface AssetResponse {
  id: string;
  assetTag: string;
  name: string;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  manufacturer: string;
  model: string;
  serialNumber: string | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  warrantyExpirationDate: string | null;
  warrantyExpired: boolean;
  warrantyExpiringSoon: boolean;
  supplier: string | null;
  condition: AssetCondition;
  status: AssetStatus;
  locationId: string | null;
  locationName: string | null;
  currentEmployeeId: string | null;
  currentEmployeeName: string | null;
  currentEmployeeDepartment: string | null;
  notes: string | null;
  retiredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssignmentResponse {
  id: string;
  assetId: string;
  assetTag: string;
  assetName: string;
  assetCategory: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  assignedByUserId: string;
  assignedByUsername: string;
  returnedByUserId: string | null;
  returnedByUsername: string | null;
  assignmentDate: string;
  expectedReturnDate: string | null;
  actualReturnDate: string | null;
  status: AssignmentStatus;
  assignmentNotes: string | null;
  returnCondition: AssetCondition | null;
  returnNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceResponse {
  id: string;
  assetId: string;
  assetTag: string;
  assetName: string;
  issueTitle: string;
  issueDescription: string;
  reportedByUserId: string;
  reportedByUsername: string;
  assignedTechnicianId: string | null;
  assignedTechnicianUsername: string | null;
  reportedDate: string;
  startDate: string | null;
  completionDate: string | null;
  status: MaintenanceStatus;
  priority: MaintenancePriority;
  repairCost: number | null;
  repairProvider: string | null;
  resolutionNotes: string | null;
  postRepairCondition: AssetCondition | null;
  createdAt: string;
  updatedAt: string;
}

export interface SoftwareLicenseResponse {
  id: string;
  softwareName: string;
  softwareVendor: string;
  maskedLicenseKey: string | null;
  licenseKey: string | null;
  licenseType: LicenseType;
  totalPurchasedSeats: number;
  allocatedSeats: number;
  availableSeats: number;
  purchaseDate: string;
  expirationDate: string | null;
  expiringSoon: boolean;
  lowSeats: boolean;
  renewalCost: number | null;
  status: LicenseStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LicenseAssignmentResponse {
  id: string;
  licenseId: string;
  softwareName: string;
  softwareVendor: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  departmentName: string;
  assignedByUserId: string;
  assignedByUsername: string;
  revokedByUserId: string | null;
  revokedByUsername: string | null;
  assignedAt: string;
  revokedAt: string | null;
  status: LicenseAssignmentStatus;
  notes: string | null;
}

export interface AuditLogResponse {
  id: string;
  actorUserId: string | null;
  actorUsername: string;
  actionType: string;
  entityType: string;
  entityId: string | null;
  description: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface NotificationResponse {
  id: string;
  title: string;
  message: string;
  type: NotificationType;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface LabelCount {
  label: string;
  count: number;
}

export interface MonthlyTrend {
  month: string;
  count: number;
}

export interface CategoryMaintenanceSummary {
  category: string;
  count: number;
  totalCost: number;
}

export interface DashboardOverviewResponse {
  totalAssets: number;
  availableAssets: number;
  assignedAssets: number;
  inRepairAssets: number;
  retiredAssets: number;
  totalEmployees?: number;
  currentWorkforce?: number;
  activeEmployees?: number;
  employeesOnLeave?: number;
  inactiveEmployees?: number;
  openOffboardings?: number;
  activeSoftwareLicenses: number;
  licensesNearingExpiration: number;
  warrantiesNearingExpiration: number;
  pendingMaintenanceRequests: number;
  overdueAssignments: number;
  recentAssignments: AssignmentResponse[];
  recentMaintenanceActivities: MaintenanceResponse[];
  upcomingLicenseExpirations: SoftwareLicenseResponse[];
  upcomingWarrantyExpirations: AssetResponse[];
  recentSystemActivities: AuditLogResponse[];
}

export interface AssetStatisticsResponse {
  totalAssets: number;
  byCategory: LabelCount[];
  byStatus: LabelCount[];
  byDepartment: LabelCount[];
  byLocation: LabelCount[];
}

export interface AssignmentStatisticsResponse {
  activeAssignments: number;
  historicalAssignments: number;
  monthlyTrends: MonthlyTrend[];
}

export interface MaintenanceStatisticsResponse {
  pendingCount: number;
  totalCompletedCost: number;
  byStatus: LabelCount[];
  openByPriority: LabelCount[];
  byCategory: CategoryMaintenanceSummary[];
}

export interface LicenseStatisticsResponse {
  activeLicenses: number;
  expiringSoonCount: number;
  totalPurchasedSeats: number;
  allocatedSeats: number;
  availableSeats: number;
}

export interface ReportSummaryResponse {
  assets: AssetStatisticsResponse;
  maintenance: MaintenanceStatisticsResponse;
  licenses: LicenseStatisticsResponse;
  totalAssetPurchaseValue: number;
  upcomingWarrantyExpirations: number;
  upcomingLicenseExpirations: number;
}
