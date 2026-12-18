# DineSync

**Less waiting. More dining.** DineSync connects table ordering, waiter service, kitchen preparation and restaurant management. It is designed for independent restaurants and cafés in Rawalpindi and Islamabad. Reducing avoidable waits from 10–20 to 2–5 minutes is a hypothesis to test. The Urban Fork and its history are fictional.

## Run a private local demonstration

Use Node.js 22 LTS with npm, Git and Docker Desktop with Linux containers on Windows or macOS, or Docker Engine with Compose v2 on Linux. Run the following in the project directory. Use npm.cmd on Windows if PowerShell restricts npm.ps1.

```sh
node scripts/setup.mjs
docker compose up --build
```

The setup script creates an ignored .env once with random credentials. The container applies checked-in SQL migrations and seeds only when DEMO_MODE=true. Open [DineSync](http://localhost:3000), [guest demo](http://localhost:3000/demo) or [staff sign-in](http://localhost:3000/login). To use the installed local Kubernetes environment, use [the app on port 31080](http://localhost:31080) and [Grafana on 31081](http://localhost:31081/d/dinesync/service-health). Localhost links work only on the machine running the services.

For a temporary public link to the local Kubernetes demo, follow the [Windows HTTPS demo instructions](docs/DEPLOYMENT.md#temporary-https-demo-on-windows). The address changes when you restart the tunnel.

### Developer installation

The host and Compose web server both default to port 3000. Run one at a time. The development Postgres service binds only to 127.0.0.1 on port 55432. If you already run PostgreSQL, create an empty database and configure DATABASE_URL for it instead.

```sh
npm ci
npm run local:setup
docker compose up -d --wait db
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```

Run migrations with Prisma migrate deploy. Use prisma migrate dev on a disposable development database when authoring changes. Running the seed twice keeps the first installation intact. To discard a local demonstration database and regenerate it, run `npm run db:reset -- --confirm`. This destroys that demo's records.

### Demonstration accounts

Use the generated DEMO_PASSWORD from the local .env for the five fictional accounts below. It is unique to this installation. Grafana uses admin and GRAFANA_PASSWORD. Never publish this file.

| Email | Access |
| --- | --- |
| owner@dinesync.test | Owner at /dashboard |
| manager@dinesync.test | Manager at /dashboard |
| waiter@dinesync.test | Dining floor at /staff/waiter |
| kitchen@dinesync.test | Kitchen display at /staff/kitchen |
| admin@dinesync.test | Platform at /admin |

Use separate browser profiles for staff roles. Both branches have Premium, ten tables, seven categories, 35 dishes, modifiers and about 90 days of synthetic orders. Starter costs PKR 2,999 per branch per month, Professional 5,999 and Premium 9,999. Upgrades and payments are simulated. No card details are accepted.

### Configuration

| Variable | Purpose |
| --- | --- |
| DATABASE_URL | Server-only Postgres URL |
| POSTGRES_PASSWORD | Local database initialization |
| APP_URL | Exact browser origin for CSRF and QR links, without trailing slash |
| DEMO_MODE | Explicitly allow demo seeding and public demo link |
| DEMO_PASSWORD | At least 12 characters for a private demo |
| GRAFANA_PASSWORD | Local dashboard administrator credential |
| TRUST_PROXY | Enable only behind a trusted proxy that rewrites forwarding headers |

### Verification

```sh
npm run lint
npm run typecheck
npm test
docker compose exec db createdb -U dinesync dinesync_test
npx playwright install chromium
node scripts/test-local.mjs
```

Create the test database once. The local test wrapper targets only dinesync_test on the development host. It uses installed Chrome on Windows. On a clean machine with bundled Chromium set PLAYWRIGHT_CHROME to an empty value. The browser suite starts the compiled standalone app on an unused localhost port 3110. The test wrapper builds it first. Plain npm test skips the database case unless DATABASE_URL ends in _test. CI uses a disposable PostgreSQL service.

## Implementation

| Location | Responsibility |
| --- | --- |
| src/app | Next.js App Router pages, JSON handlers, /health, /live and /metrics |
| src/features and src/components | React, Motion, Radix primitives, Manrope, Tailwind and Recharts |
| src/server and src/lib | Prisma, Zod, sessions, role policies, financial logic and analytics |
| prisma | PostgreSQL schema, migration history and demo seed |
| docker and docker-compose.yml | Standalone non-root production image and local stack |
| k8s, monitoring and .github/workflows | Cluster, dashboards, alerting and GitHub Actions |
| scripts and tests | Setup, migration runner, seed utilities, Vitest and Playwright |

[Architecture](docs/ARCHITECTURE.md) · [Schema and ER diagram](docs/DATABASE.md) · [API and routes](docs/API.md) · [Security](docs/SECURITY.md) · [Demo guide](docs/DEMO_GUIDE.md) · [Deployment](docs/DEPLOYMENT.md) · [Verification ledger](docs/IMPLEMENTATION_STATUS.md)

## Deployment and limitations

Use the [Kubernetes instructions](docs/DEPLOYMENT.md) for local installation, main-branch releases, verification, rollback and production configuration. Keep demo data off in production. Configure TLS, backups, unique secrets and a restricted monitoring network. The included local manifests assume Docker Desktop. They do not provision a public domain.

Today the app polls every four seconds, uses a curated local image library and supports simulated settlement. Receipts are table-level and splitting is illustrative. Forecasts are statistical baselines. Future work includes a payment provider, independent field evaluation of waiting times, inventory integration and a managed backup and recovery drill.

## Project credit

M Israr ul Haq is the named submitter. Development was assisted by Codex. Use the reviewed pull request history for change attribution. No unverified teammate roles are attributed here.
