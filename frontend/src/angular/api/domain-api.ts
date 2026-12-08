import { Injectable, inject } from '@angular/core';
import { ApiClient } from './api-client';
import { createAuthService } from './auth-api';
import { createDashboardService } from './dashboard-api';
import { createAssetService } from './asset-api';
import { createEmployeeService } from './employee-api';
import { createAssignmentService } from './assignment-api';
import { createMaintenanceService } from './maintenance-api';
import { createLicenseService } from './license-api';
import { createDepartmentService } from './department-api';
import { createLocationService } from './location-api';
import { createReportService } from './report-api';
import { createAuditLogService } from './audit-log-api';
import { createNotificationService } from './notification-api';
import { createUserService } from './user-api';
import { createOffboardingService } from './offboarding-api';
import { createRequestService } from './request-api';
import { createPlanningService } from './planning-api';

@Injectable({ providedIn: 'root' })
export class DomainApi {
  private readonly client = inject(ApiClient);

  readonly authService = createAuthService(this.client);
  readonly dashboardService = createDashboardService(this.client);
  readonly assetService = createAssetService(this.client);
  readonly employeeService = createEmployeeService(this.client);
  readonly assignmentService = createAssignmentService(this.client);
  readonly maintenanceService = createMaintenanceService(this.client);
  readonly licenseService = createLicenseService(this.client);
  readonly departmentService = createDepartmentService(this.client);
  readonly locationService = createLocationService(this.client);
  readonly reportService = createReportService(this.client);
  readonly auditLogService = createAuditLogService(this.client);
  readonly notificationService = createNotificationService(this.client);
  readonly userService = createUserService(this.client);
  readonly offboardingService = createOffboardingService(this.client);
  readonly requestService = createRequestService(this.client);
  readonly planningService = createPlanningService(this.client);
}
