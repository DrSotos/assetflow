# Delivery review

## Working baseline

AssetFlow can be built and started as a three-service Compose stack with an NGINX frontend, a Spring Boot API and PostgreSQL. Flyway builds the schema and supplies reference data. With the development profile, the stack starts with sample users and inventory.

The backend suites verify validation, authentication, authorization, migrations and domain workflows on PostgreSQL. The browser suite covers sign-in, session renewal across tabs, employee access, equipment transfers and returns, maintenance, software license capacity, CSV export, notifications and administration. The delivery workflow exercises those browser scenarios against the packaged images.

## Follow-up work

| Area | Remaining work |
| --- | --- |
| Hosted CI and registry | Put the project at the root of its GitHub repository and observe the first Actions run and tagged GHCR publish under the repository's permissions. |
| Production initialization | Configure the one-time administrator bootstrap and verify first sign-in in the hosted environment. |
| Operations | Select a deployment target, configure TLS and runtime secrets, and exercise backup and restore with that environment. |
| Multi-instance authentication | Move rate-limit state to a shared store or apply a shared policy at the gateway before running multiple API replicas. The current limiter tracks requests independently within each API process. |
| Spreadsheet exports | Add spreadsheet-safe formatting for user-provided text in asset and report exports. |
| Further development | Continue from the tested baseline when the next product requirements are defined. |

## Angular migration checklist

The migration starts at `4b650ff` on `main`, the merged employee offboarding release. The baseline GitHub Actions run verified the backend, production frontend build and Chromium through the isolated Compose stack. It includes the five-role permission model, problem reports, equipment and software requests, and overdue returns. [Baseline CI](https://github.com/DrSotos/assetflow/actions/runs/48010554773)

| Surface | Routes and behaviors carried forward | Verification |
| --- | --- | --- |
| Identity and workspace | Sign-in, logout, direct links, session restore and refresh, role-aware navigation, theme and search | Angular HTTP tests and Chromium with seeded users |
| Inventory | Dashboard, Assets and asset details, assignment and maintenance history, search, filters, sort, CSV and return to list state | Chromium inventory, warranty and deep-link scenarios |
| Employees and operations | Employees, My equipment, equipment assignments and history, transfers, returns, extensions and IT offboarding | Chromium workflow, eligibility and viewport scenarios |
| Maintenance and licenses | Maintenance reporting, technician assignment, status and completion, overlapping repairs, license management, masked keys, seat allocation and revocation | Chromium workflow scenarios and backend role and eligibility integration tests |
| IT requests | Employee problem reports, equipment and software requests, IT triage and fulfillment | Chromium workflow and backend integration tests |
| Administration | Departments, Locations, Reports, Audit Log, Settings, Notifications, role assignment and permission summaries | Chromium organization, auditing, CSV and account scenarios |

Angular is the browser framework. The release uses Angular 21.2.27, Angular CLI 21.2.32, TypeScript 5.9.3 and Node.js 24. The production database and Render settings are outside this migration.
