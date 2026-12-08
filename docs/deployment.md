# Docker delivery and operations

## Local stack

The [Compose stack](../docker-compose.yml) builds the API with Maven and Java 21 and compiles the frontend with Node.js. The runtime images use a Java runtime and unprivileged NGINX. The browser sends API calls to the same origin as the SPA. NGINX forwards API, Swagger and health requests to the Compose `api` service.

NGINX sets the forwarded client address from its own connection. Spring Boot resolves it through the container's trusted proxy handling, so application rate limiting can use the address seen at the web gateway.

Compose starts the API after PostgreSQL passes its health check. Flyway applies schema changes and the API's readiness probe becomes healthy. NGINX starts after the API is ready. Both published ports bind to loopback. The API connects to `postgres:5432` inside the Compose network, independent of the host-facing `POSTGRES_PORT`.

```bash
docker compose up --build -d --wait
docker compose ps
docker compose logs -f api
```

The root `.env` supplies credentials and keys at runtime. The [example](../.env.example) contains development settings. Copy it once for local development and keep the resulting `.env` private.

To verify the packaged application against a dedicated Compose database, for example on a machine that already runs AssetFlow, use distinct ports and a project name. The commands below use Bash.

```bash
FRONTEND_PORT=13000 POSTGRES_PORT=15432 docker compose --env-file .env.example \
  -p assetflow-delivery-check up --build -d --wait
ASSETFLOW_E2E_BASE_URL=http://127.0.0.1:13000 npm run test:e2e --prefix frontend
docker compose --env-file .env.example -p assetflow-delivery-check down --volumes
```

The last command removes the named verification project's database volume. Use `docker compose down` without `--volumes` for the regular development stack.

## GitHub Actions and container releases

The [workflow](../.github/workflows/ci.yml) runs for pull requests, pushes to `main` or `master`, version tags and manual runs. It verifies the Java API with Testcontainers, checks the frontend, then builds and runs the delivery images and tests them in Chromium.

A pushed version tag such as `v1.2.3` publishes the same tested images to `ghcr.io/<owner>/<repository>-api:v1.2.3` and `ghcr.io/<owner>/<repository>-web:v1.2.3` after both verification jobs pass. The publish job uses the repository's `GITHUB_TOKEN` with package write permission. Package visibility and deployment remain GitHub and environment settings. The workflow expects this project directory to be the GitHub repository root. See the [GitHub Packages publishing guide](https://docs.github.com/en/packages/managing-github-packages-using-github-actions-workflows/publishing-and-installing-a-package-with-github-actions).

To run a published version, set `ASSETFLOW_API_IMAGE` and `ASSETFLOW_WEB_IMAGE` in the deployment's `.env` to matching release tags. Authenticate to the registry if the images are private, then run these commands from the Compose directory.

```bash
docker compose pull
docker compose up -d --no-build --wait
```

## Preparing a production environment

1. Set a non-development Spring profile and supply unique runtime values for `POSTGRES_PASSWORD`, `JWT_SECRET` and `APP_ENCRYPTION_KEY`. The signing secret needs at least 32 bytes. The encryption key must decode from Base64 to exactly 32 bytes. Preserve the encryption key when moving the database so stored license keys remain readable.
2. On a fresh database, start the `production` profile with `ASSETFLOW_BOOTSTRAP_ADMIN_EMAIL` and a unique `ASSETFLOW_BOOTSTRAP_ADMIN_PASSWORD` to create the `admin` account. Flyway creates the roles first. Remove the bootstrap password from the deployment configuration after the first sign-in and rotate the account password. The sample user and asset seeding runs under the `dev` profile.
3. Put an HTTPS reverse proxy or ingress in front of the web service. Keep PostgreSQL and the API private. Configure production origins and trusted proxy handling at the deployment boundary. Decide whether to expose Swagger and health routes to external users.
4. Back up PostgreSQL and verify a restore before a release with a schema migration. Flyway applies pending migrations at startup. A database restore may be needed when rolling back across a schema change.

To take a custom-format backup from the Compose database, write the dump in the container and copy it out.

```bash
docker compose exec -T postgres sh -c 'pg_dump -Fc -U "$POSTGRES_USER" -f /tmp/assetflow.dump "$POSTGRES_DB"'
docker compose cp postgres:/tmp/assetflow.dump ./assetflow.dump
```

## Vercel and Render hosting

The [Render Blueprint](../render.yaml) creates a Docker web service and PostgreSQL in the same region. It generates the signing key, encryption key and initial admin password in Render. Supply the administrator email and set `CORS_ALLOWED_ORIGINS` to the canonical Vercel URL, including `https://` and excluding any trailing slash. The administrator signs in as `admin` using the bootstrap password stored in Render.

Import the same GitHub repository in Vercel with `frontend` as the root directory. Set the public build variable `ASSETFLOW_API_BASE_URL` to the Render API origin followed by `/api/v1`. Existing projects can continue using `VITE_API_BASE_URL` as a fallback. The build writes the API URL to `runtime-config.js` and emits the static Angular frontend in `dist/browser`. For a preview that exercises authenticated flows, configure the preview API setting and CORS against a separate QA backend with its own database. The [Vercel configuration](../frontend/vercel.ts) handles direct navigation to frontend routes and redirects this project's production deployment URLs to `https://assetflow-rose-theta.vercel.app`. Use that stable origin in Render's CORS settings.

The checked-in Blueprint selects free plans. For deployment planning, check the current retention and availability limits for your Render plan. [Render free plan limits](https://render.com/docs/free)

Authentication rate limits are currently scoped to each API process. A multi-instance deployment needs a shared rate-limit policy.

On Render, a successful readiness response includes the deployed Git branch and SHA in the `X-AssetFlow-Branch` and `X-AssetFlow-Commit` headers when Render supplies those values.

## Scheduled employee operations

Set `ASSETFLOW_BUSINESS_TIME_ZONE` to an IANA zone such as `Europe/Athens` when the organization uses a local business date. The default is `UTC`. Employee departures and overdue returns use this setting.

The API processes scheduled cutoffs and reminders while it is running. It picks up persisted work on startup after downtime. Authentication and assignment eligibility check the departure date directly. A deployment that must persist cutoffs and send reminders while idle needs an always-on API instance.
