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

The browser uses TanStack Query for API state. Spring Security checks permissions and the relevant service checks ownership where employees can view their own resources. License keys are stored encrypted and decrypted only for callers with `LICENSE_VIEW_KEY`. The API stores hashes for opaque refresh tokens and rotates them transactionally.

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

The five seeded roles are `SUPER_ADMIN`, `IT_ADMIN`, `IT_TECHNICIAN`, `HR_MANAGER` and `EMPLOYEE`. Flyway migrations define role permissions. The API also enforces ownership of self-service requests and scopes technician access to assigned maintenance. User-account administration is restricted to super admins.
