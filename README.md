# AssetFlow

AssetFlow is an IT asset management application for tracking equipment, employee assignments, repairs and software licenses. It gives IT and HR teams a shared inventory while employees can view their own equipment and license history.

- Track asset condition, location, ownership and warranty dates. Export filtered inventory to CSV.
- Assign, transfer and return equipment with a permanent assignment history.
- Record maintenance requests, repairs, technicians and costs.
- Track software license seats, allocations and upcoming expirations.
- Manage users, departments and locations. Review reports, audit events and notifications according to the signed-in user's permissions.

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

The development accounts share the password `AssetFlowDev!2026`. The seed runner only creates these accounts when the development database has no users.

Use `docker compose logs -f api` to follow API and migration logs. Use `docker compose down` to stop the stack and preserve the database volume.

## Develop locally

The backend uses Java 21, Maven 3.9, Spring Boot, Spring Security, JPA, PostgreSQL and Flyway. The frontend uses Node.js 24, React, TypeScript, Vite, Tailwind CSS and TanStack Query. NGINX serves the compiled SPA and proxies the API in the Docker stack.

For watch mode, start only PostgreSQL with `docker compose up -d --wait postgres` after copying `.env`. Run the following in separate terminals at the project root.

```bash
mvn -f backend/pom.xml -Dspring-boot.run.profiles=dev spring-boot:run
```

```bash
npm ci --prefix frontend
npm run dev --prefix frontend
```

Vite serves the frontend on [port 5173](http://localhost:5173) and proxies `/api` to Spring Boot on port 8080. For native development, export any overrides in the process environment. The bare Maven command does not load the Compose `.env` file. In PowerShell, use `npm.cmd` if script execution blocks `npm`.

| Settings | Purpose |
| --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database name and credentials. Compose supplies the internal JDBC URL. |
| `POSTGRES_PORT`, `FRONTEND_PORT` | Loopback ports for native database tools and the packaged frontend. |
| `DB_URL`, `SERVER_PORT` | Overrides for the native Spring Boot process. |
| `SPRING_PROFILES_ACTIVE` | Controls development seeding and application settings. |
| `JWT_SECRET`, `APP_ENCRYPTION_KEY` | JWT signing and license-key encryption. Use distinct secrets for real deployments. |
| `JWT_ACCESS_EXPIRATION_MS`, `JWT_REFRESH_EXPIRATION_MS` | Lifetime of access and refresh tokens. |
| `CORS_ALLOWED_ORIGINS` | Comma-separated origins for browsers calling the API across origins. |

## API and tests

The Compose stack serves [Swagger UI](http://localhost:3000/swagger-ui.html), [OpenAPI JSON](http://localhost:3000/v3/api-docs) and [readiness](http://localhost:3000/actuator/health/readiness) through the frontend origin. With native Spring Boot, use the same paths on port 8080.

```bash
mvn -B -f backend/pom.xml verify
npm ci --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
```

The backend suite starts PostgreSQL with Testcontainers and requires Docker. For browser tests with a separate temporary database, run the following from the project root.

```bash
docker compose -f docker-compose.test.yml up -d --wait
cd frontend
npx playwright install chromium
npm run test:e2e
cd ..
docker compose -f docker-compose.test.yml down
```

Set `ASSETFLOW_E2E_BASE_URL` to exercise a dedicated, seeded Compose stack with the same suite. Browser tests create records and change account passwords, so point them at a disposable stack. With Microsoft Edge already installed, set `PLAYWRIGHT_CHROMIUM_CHANNEL=msedge` instead of downloading Chromium.

## Screenshot

![AssetFlow dashboard showing inventory counts, category and status breakdowns, and assignment activity](docs/images/dashboard.png)

## Project documentation

- [Architecture, ER diagram and business rules](docs/architecture.md)
- [REST API guide](docs/api.md)
- [Docker delivery, release workflow and operations](docs/deployment.md)
- [Delivery review and follow-up work](docs/review.md)
