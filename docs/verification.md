# Verification and test coverage

GitHub Actions runs the Spring Boot tests against disposable PostgreSQL databases, the Angular unit suite, and the production Angular build. The delivery job then checks the packaged Docker stack in Chromium using seeded accounts and inventory. The workflow verifies that the application shell on nested routes is Angular. [Delivery workflow](../.github/workflows/ci.yml)

| Surface | Routes and behaviors carried forward | Verification |
| --- | --- | --- |
| Identity and workspace | Sign-in, logout, direct links, session restore and refresh, role-aware navigation, theme and search | Angular HTTP tests and Chromium with seeded users |
| Inventory | Dashboard, Assets and asset details, assignment and maintenance history, search, filters, sort, CSV and return to list state | Chromium inventory, warranty and deep-link scenarios |
| Employees and operations | Employees, My equipment, equipment assignments and history, transfers, returns, extensions and IT offboarding | Chromium workflow, eligibility and viewport scenarios |
| Maintenance and licenses | Maintenance reporting, technician assignment, status and completion, overlapping repairs, license management, masked keys, seat allocation and revocation | Chromium workflow scenarios and backend role and eligibility integration tests |
| IT requests | Employee problem reports, equipment and software requests, IT triage and fulfillment | Chromium workflow and backend integration tests |
| Administration | Departments, Locations, Reports, Audit Log, Settings, Notifications, role assignment and permission summaries | Chromium organization, auditing, CSV and account scenarios |

## Angular migration record

The Angular migration used `4b650ff` as its baseline. The baseline preserved the five-role permission model, offboarding, problem reports, equipment and software requests, and overdue returns. [Baseline CI](https://github.com/DrSotos/assetflow/actions/runs/48010554773)

The Angular-only frontend passed the same packaged delivery checks after the migration merged. [Angular delivery CI](https://github.com/DrSotos/assetflow/actions/runs/48058530937)

## Open coverage gaps

The browser suite uses Chromium. Spreadsheet-specific handling of user-provided text in CSV exports and hosted backup restores are outside the automated suite. The [deployment guide](deployment.md) describes the backup procedure.
