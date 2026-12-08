# Architecture and data model

AssetFlow has an Angular SPA, one Spring Boot API and one PostgreSQL database. The API organizes code by business domain. Controllers validate request DTOs. Transactional services enforce state and authorization rules. Repositories handle persistence and mappers build response DTOs.

```mermaid
flowchart LR
    Browser["Browser • Angular SPA"] --> Web["NGINX • static files and same-origin API proxy"]
    Web --> API["Spring Boot • REST controllers"]
    API --> Security["JWT authentication and permissions"]
    API --> Services["Transactional domain services"]
    Services --> Repos["JPA repositories"]
    Repos --> DB[("PostgreSQL")]
    Flyway["Flyway migrations"] --> DB
```

The Angular SPA uses the router for page access and navigation, Angular signals for session and workspace state, and typed services built on Angular `HttpClient` for REST requests. Successful mutations invalidate the current workspace view, and selected operational pages poll for changes. The HTTP client coordinates refresh requests and uses Web Locks across tabs where supported. Spring Security checks permissions and the relevant service checks ownership where employees can view their own resources. License keys are stored encrypted and decrypted only for callers with `LICENSE_VIEW_KEY`. The API stores hashes for opaque refresh tokens and rotates them transactionally.

## Entity relationships

The diagram shows the main domain and access-control relationships. The [schema migration](../backend/src/main/resources/db/migration/V1__init_schema.sql) defines the exact columns, optional references and indexes.

```mermaid
erDiagram
    DEPARTMENTS ||--o{ EMPLOYEES : contains
    LOCATIONS |o--o{ EMPLOYEES : houses
    LOCATIONS |o--o{ ASSETS : holds
    EMPLOYEES |o--o| USERS : links
    ASSET_CATEGORIES ||--o{ ASSETS : classifies
    EMPLOYEES |o--o{ ASSETS : currently_holds
    ASSETS ||--o{ ASSET_ASSIGNMENTS : records
    EMPLOYEES ||--o{ ASSET_ASSIGNMENTS : receives
    ASSETS ||--o{ MAINTENANCE_RECORDS : undergoes
    SOFTWARE_LICENSES ||--o{ LICENSE_ASSIGNMENTS : allocates
    EMPLOYEES ||--o{ LICENSE_ASSIGNMENTS : receives
    USERS ||--o{ USER_ROLES : has
    ROLES ||--o{ USER_ROLES : grants
    ROLES ||--o{ ROLE_PERMISSIONS : contains
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : defines
    USERS ||--o{ REFRESH_TOKENS : authorizes
    USERS ||--o{ NOTIFICATIONS : receives
    USERS |o--o{ AUDIT_LOGS : acts_in
```

`V1` creates the schema. [`V2`](../backend/src/main/resources/db/migration/V2__seed_reference_data.sql) seeds roles, permissions and asset categories. Development accounts and sample domain data are created by the `dev` profile.

## Business rules

| Workflow | Enforcement |
| --- | --- |
| Asset assignment | The asset must be available and free of active maintenance. The employee must be active. A partial unique index allows one active assignment per asset. |
| Return and transfer | The API closes the existing assignment and retains its history. Transfer creates a new assignment for a different active employee. Return records the equipment condition and updates the asset state. |
| Retirement and deletion | Active assignments and repairs prevent retirement. An asset with assignment or maintenance history cannot be deleted. |
| Maintenance | Creating a request sets the asset to `IN_REPAIR`. Completion records its condition. Completion or cancellation can restore its availability or assignment state when the last active repair ends. |
| License allocation | A license must be active and within its validity period, with an available seat. An active employee can hold at most one active allocation for a given license. Revocation frees a seat and retains history. |
| Employee offboarding | A departure date cuts off account access and new equipment or license assignments. The checklist stays open until IT returns or transfers active equipment and revokes remaining license seats. |
| IT requests | Employees submit and track their own requests. IT acceptance opens one repair ticket for a problem report. An approved equipment or software request is fulfilled by a separate assignment or allocation. |
| Overdue returns | An active assignment becomes overdue after its expected return date in the business timezone. IT can extend the due date. Each overdue assignment and due date produces one reminder per recipient. |
| Audit and notifications | Business events record audit entries. Notifications are scoped to their recipient. |

## Roles and record scope

The table describes the seeded roles for the workflows below. Users with multiple roles receive their combined permissions. Spring Security and service-level record checks remain authoritative.

| Role | Screens and record scope | Actions |
| --- | --- | --- |
| Super Admin | Employee directory, all offboardings including private HR details, maintenance, assignment and license records, Users and Audit Log | Edit employee and leave details, schedule and cancel departures, resolve IT obligations, manage maintenance and accounts, and review audit events |
| HR Manager | Employee directory, profiles and departure history with private HR details, read-only equipment and license context | Edit employee and leave details, schedule and cancel departures |
| IT Admin | Employee directory, operational queue and history without private HR details, assignment and license records, and all maintenance records | Edit employee details, triage IT requests, assign, transfer, return and revoke resources, and manage maintenance |
| IT Technician | Shared dashboard, equipment and employee directory, assignment records, and maintenance records assigned to that technician | Report maintenance and update the progress of assigned tickets |
| Employee | My equipment, own profile, own assignments, own license allocations and own IT requests | Report problems with assigned equipment and request equipment or software |

Offboarding records are scheduled, in progress after effective-date cutoff, completed once all IT obligations are resolved, or canceled before the departure date. Future departures with no obligations remain open. A due departure with no obligations moves directly to Completed / History. Private departure type and notes are limited to HR managers and super admins in offboarding views. Employee search, CSV exports and workflow audit events do not include those fields. Historical rows with no type show “Not recorded.”

Current workforce is Active plus On leave. The corresponding dashboard cards and employee filters use the same effective business date. Inactive is an employment status, and a recorded departure date is shown when present. All records includes historical entries. Offboarding in progress counts open records, including scheduled departures. A person drops out of Current workforce on the effective departure date while IT obligations can remain open.

## Resource planning

The view combines a current snapshot with an inclusive date-window forecast. Super admins, HR managers, and IT admins can open it. HR sees workforce and scheduled departures, while IT sees the shared availability pool, expected releases, and pending or approved demand. Super admins can see both sections. No departure type or private notes are returned.

The department filter scopes workforce, scheduled departures, forecast assignments and open demand by the employee's current department. Available equipment has no assigned department and software seats are shared, so the shared pool appears only under all departments. The date window filters dated forecasts and scheduled departures. It does not filter the current workforce, stock or unfulfilled demand.

An eligible equipment assignment appears once on its earliest expected return or open offboarding date in the selected window. Equipment under repair is excluded from expected releases. Active software allocations with a dated open departure appear once if the license is still usable on that date. A forecast never changes stock. A recorded return or revocation removes the forecast and updates stock under the normal inventory rules. Future leave is outside this view because employee leave status has no recorded start or end date.
