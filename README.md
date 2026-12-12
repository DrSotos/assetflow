# AssetFlow

AssetFlow helps IT and HR answer three questions about a device or software seat. Who has it? When should it come back? Can it be assigned again?

A request can start with an employee, move through IT approval and end with a recorded handover. When that employee leaves, the same history helps IT find outstanding equipment and software access.

[Quick start](#start-with-docker-compose) · [Development](#develop-locally) · [Testing](#api-and-tests) · [Deployment](#deployment) · [Screenshots](#screenshots) · [Documentation](#project-documentation)

## What you can do

| Workspace | Typical tasks |
| --- | --- |
| Operations overview | Check stock by status, monthly assignment activity and workforce changes. Open common tasks from role-specific shortcuts. |
| Inventory | Find devices by condition, location or warranty. Export a filtered CSV, inspect a device and return to the same list. |
| Assignments | Issue, transfer, extend and return equipment. Review the history of each handover. |
| Service desk | Triage problems and equipment or software requests. Track approval separately from fulfillment. Assign repairs to technicians and record costs. |
| Software | Track purchased seats, allocate or revoke access and monitor upcoming expirations. |
| Workforce and planning | Schedule departures, review missing returns and compare expected releases with current availability for a selected period. |
| Administration | Manage accounts, departments and locations. Review notifications, reports and audit events. |
| Employee self-service | Review personal equipment and licenses, report an issue or submit a request. |

Navigation follows account permissions. Where search is available, press **Ctrl+K** or **Cmd+K** to open it.

## Start with Docker Compose

Install Docker Desktop or Docker Engine with the Compose plugin. Run these commands from the project root.

```bash
cp .env.example .env
docker compose up --build -d --wait
```

On Windows PowerShell, use `Copy-Item .env.example .env` for the first command. Open [AssetFlow](http://localhost:3000), or use the port set by `FRONTEND_PORT` in `.env`. PostgreSQL stores data in a named volume. The API applies Flyway migrations on startup and seeds sample records in the `dev` profile.

| Demo username | Role |
| --- | --- |
| `admin` | Super admin |
| `it.admin` | IT admin |
| `tech` | IT technician |
| `hr` | HR manager |
| `employee` | Employee self-service |

The five demo accounts use `ASSETFLOW_DEMO_PASSWORD` from your local `.env`. The [sample value](.env.example) is public test data. Use it only on an isolated development database. If you have an older `.env`, add this setting before creating a fresh database. The seed runner creates accounts only when the user table is empty, so restarting Compose preserves changed passwords.

### Try a complete workflow

1. Sign in as `employee` and submit an equipment request.
2. Sign in as `it.admin`, find the request and approve it. Check the pending fulfillment step.
3. Assign an available device to fulfill the request. Open its assignment history and check the recipient.
4. Sign back in as `employee` and confirm the device appears in **My equipment**.

Use `docker compose logs -f api` to follow API and migration logs. Use `docker compose down` to stop the stack and preserve the database volume.

## How the application fits together

In Compose, the browser connects to NGINX. It serves the Angular application and forwards API traffic to Spring Boot. The API checks permissions, applies assignment rules and persists records in PostgreSQL.

| Path | Contents |
| --- | --- |
| [frontend/src/angular](frontend/src/angular) | Workspace navigation, pages, forms and API clients |
| [frontend/e2e](frontend/e2e) | Playwright browser journeys and shared helpers |
| [backend/src/main/java/com/assetflow](backend/src/main/java/com/assetflow) | Spring controllers, business rules, security and persistence |
| [backend/src/main/resources](backend/src/main/resources) | Application profiles and Flyway migrations |
| [backend/src/test](backend/src/test) | Backend tests and test configuration |
| [docs](docs) | Architecture, REST API, deployment and verification guides |

## Develop locally

The backend uses Java 21, Maven 3.9, Spring Boot, Spring Security, JPA, PostgreSQL and Flyway. The frontend uses Node.js 24, Angular 21, PrimeNG 21, TypeScript 5.9 and Tailwind CSS. NGINX serves the compiled SPA and proxies the API in the Docker stack.

For watch mode, start only PostgreSQL with `docker compose up -d --wait postgres` after copying `.env`. Run the following in separate terminals at the project root.

```bash
# Export ASSETFLOW_DEMO_PASSWORD from your local .env before starting a fresh database.
mvn -f backend/pom.xml -Dspring-boot.run.profiles=dev spring-boot:run
```

```bash
npm ci --prefix frontend
npm run dev --prefix frontend
```

Angular CLI serves the frontend on [port 5173](http://localhost:5173) and proxies `/api` to Spring Boot on port 8080. For native development, export any overrides in the process environment. The bare Maven command does not load the Compose `.env` file. In PowerShell, use `npm.cmd` if script execution blocks `npm`.

| Settings | Purpose |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database name and credentials. Compose supplies the internal JDBC URL. |
| `POSTGRES_PORT`, `FRONTEND_PORT` | Loopback ports for native database tools and the packaged frontend. |
| `DB_URL`, `SERVER_PORT` | Overrides for the native Spring Boot process. |
| `ASSETFLOW_DEMO_PASSWORD` | Initial password for seeded development accounts. CI generates a new password per run. |
| `SPRING_PROFILES_ACTIVE` | Controls development seeding and application settings. |
| `JWT_SECRET`, `APP_ENCRYPTION_KEY` | JWT signing and license-key encryption. Use distinct secrets for real deployments. |
| `JWT_ACCESS_EXPIRATION_MS`, `JWT_REFRESH_EXPIRATION_MS` | Lifetime of access and refresh tokens. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins for browsers calling the API across origins. |
| `ASSETFLOW_BUSINESS_TIME_ZONE` | Business date for departures and overdue returns. Defaults to `UTC`. |

## API and tests

The Compose stack serves [Swagger UI](http://localhost:3000/swagger-ui.html), [OpenAPI JSON](http://localhost:3000/v3/api-docs) and [readiness](http://localhost:3000/actuator/health/readiness) through the frontend origin. With native Spring Boot, use the same paths on port 8080.

```bash
mvn -B -f backend/pom.xml verify
npm ci --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
```

The backend suite starts PostgreSQL with Testcontainers and requires Docker. For browser tests, copy `.env.example` to `.env` if needed and set `ASSETFLOW_DEMO_PASSWORD` to the same value for Compose and Playwright. With a separate temporary database, run the following from the project root.

```bash
docker compose -f docker-compose.test.yml up -d --wait
cd frontend
npx playwright install chromium
npm run test:e2e
cd ..
docker compose -f docker-compose.test.yml down
```

Set `ASSETFLOW_E2E_BASE_URL` to exercise a dedicated, seeded Compose stack with the same suite. Browser tests create records and change account passwords, so point them at a disposable stack. With Microsoft Edge already installed, set `PLAYWRIGHT_CHROMIUM_CHANNEL=msedge` instead of downloading Chromium.

The numbered browser specs run with one worker against a shared sign-in limit. Without an external base URL, Playwright starts Angular on port 15173 and proxies requests to the test API on port 18080.

## Deployment

- **Docker** — The [delivery workflow](.github/workflows/ci.yml) verifies pull requests and builds the application stack. Pushing a `v*` tag publishes verified container images to GitHub Container Registry.
- **Vercel and Render** — Use [frontend](frontend) as the Vercel root. Set `ASSETFLOW_API_BASE_URL` to the Render API origin with `/api/v1` appended. Set `CORS_ALLOWED_ORIGINS` on Render to the frontend origin without a trailing slash. Use a separate API and database for preview testing.
- **First production start** — Use the `production` profile, unique signing and encryption keys, and the [bootstrap admin procedure](docs/deployment.md#preparing-a-production-environment). Keep passwords and private keys in the hosting provider's secret settings. Only the API address belongs in the browser build.
- **Scheduled work** — The API processes departures and reminders while running and catches up on startup. Use an always-on API if these jobs must run during idle periods.

## Screenshots

These views use sample records from an isolated development database.

### Operations dashboard

![Dashboard with workforce totals, asset status and monthly assignments](docs/images/dashboard.png)

### Asset inventory

![Asset inventory with search, filters and equipment records](docs/images/assets.png)

### Active assignments

![Active assignments showing equipment and recipients](docs/images/assignments.png)

## Project documentation

- [Architecture, ER diagram and business rules](docs/architecture.md)
- [REST API guide](docs/api.md)
- [Docker delivery, release workflow and operations](docs/deployment.md)
- [Verification and test coverage](docs/verification.md)

## License

Copyright © 2026 DrSotos. All rights reserved. See [LICENSE](LICENSE) for the terms of portfolio review.
