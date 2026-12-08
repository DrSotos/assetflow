# REST API guide

API routes start with `/api/v1`. The deployed application serves the generated OpenAPI specification at `/v3/api-docs` and the interactive Swagger UI at `/swagger-ui.html`. Use the same origin as the application.

## Sign in and read the asset list

Send JSON containing `usernameOrEmail` and `password` to `POST /api/v1/auth/login`. The response contains an `accessToken`, a `refreshToken`, the access-token lifetime and the user's roles and permissions. In Swagger UI, use **Authorize** with the access token. For other clients, send the header `Authorization: Bearer <access-token>`.

```bash
curl -H "Authorization: Bearer $ACCESS_TOKEN" \
  "http://localhost:3000/api/v1/assets?page=0&size=20&sort=name,asc&status=AVAILABLE"
```

Use the latest refresh token with `POST /api/v1/auth/refresh` to receive a new token pair. Send the refresh token in the body and the access token in the authorization header to `POST /api/v1/auth/logout` to revoke the refresh token. An already issued access token can remain valid until its expiry. The frontend handles renewal automatically.

## Resource groups

| Path under `/api/v1` | Operations |
| --- | --- |
| `/auth` | Login, refresh, logout, current profile and password change |
| `/assets`, `/asset-categories` | Inventory, category lookup, status changes, history and CSV export |
| `/employees`, `/departments`, `/locations` | Employee records and organization data |
| `/assignments` | Active, overdue and historical assignments, issue, transfer, return and due-date extensions |
| `/offboarding`, `/offboarding/history`, `/employees/{id}/offboarding` | Open IT queue, completed and canceled departures, employee review, scheduling and cancellation before the departure date |
| `/requests` | Employee problem reports and equipment or software requests, triage and fulfillment |
| `/maintenance` | Create, update and complete maintenance requests |
| `/licenses` | License details, expiring licenses, seat allocations and revocation |
| `/dashboard`, `/reports` | Operational counts, summaries and CSV reports |
| `/resource-planning` | Permission-scoped current snapshot and forecast with optional `departmentId`, `from`, and `to` |
| `/notifications` | List notifications, unread count and mark as read |
| `/audit-logs` | Filter and inspect recorded audit events |
| `/users`, `/roles`, `/permissions` | User account administration, eligible employee lookup and role definitions |

Paged responses contain `content`, `page`, `size`, `totalElements`, `totalPages`, `first` and `last`. List routes accept zero-based pages and route-specific filters. Check Swagger for the supported parameters.

Employees can be filtered with `workforce=CURRENT|ACTIVE|ON_LEAVE|INACTIVE|ALL`. The unfiltered API still returns all records, and the Employees screen starts with Current workforce. Existing `status` requests remain supported. Resource Planning defaults to the current business date through 30 days later and accepts explicit date ranges of up to 366 days.

Assignment records closed by current transfers have status `TRANSFERRED`. Ordinary returns have status `RETURNED`. Older transfers can still appear as `RETURNED`. The historical transfer audit event identifies the new assignment and the employees. It does not record the ID of the assignment that closed. Existing assignment and audit records retain their original values.

| Status | Meaning |
| --- | --- |
| `400` | Invalid request or field validation failure |
| `401` | Authentication is missing or invalid |
| `403` | The account lacks permission for the operation or resource |
| `404` | Resource not found |
| `409` | Conflict with current data, such as a duplicate asset tag |
| `422` | The operation violates a domain rule |
| `429` | Authentication rate limit reached |

API errors include a machine-readable `code` and a human-readable `message`. Field validation responses include `fieldErrors`. Export requests return CSV.
