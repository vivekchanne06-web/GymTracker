# GymTracker V2 — Development Setup

## 1. Prerequisites

- Node.js 24
- npm 11
- Git
- MongoDB Atlas
- VS Code

## 2. Workspace

| Version | Folder | Branch |
|---|---|---|
| V1 | GymTracker | main |
| V2 | GymTracker-v2 | develop/v2 |

Both workspaces belong to the same Git repository. Use a dedicated feature branch from `develop/v2` for V2 changes. Production V1 remains on `main`.

## 3. Install Dependencies

```bash
npm ci --prefix backend
npm ci --prefix frontend
```

## 4. Backend Environment

Use [backend/.env.example](../../backend/.env.example) for variable names and local defaults. Keep actual credentials and owner identifiers in the local environment.

| Variable | Backend use |
|---|---|
| `MONGO_URI` | Requires the database path `gymtracker_v2_dev`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google web application credentials used for the authorization-code flow. |
| `GOOGLE_CALLBACK_URL` | Register the exact local URL `http://localhost:3000/api/v1/auth/google/callback` for the default port. |
| `FRONTEND_URL`, `FRONTEND_ORIGINS` | Frontend redirect base and comma-separated trusted origins for credentialed CORS and mutation checks. Local frontend default is `http://localhost:5173`. |
| `PORT`, `NODE_ENV`, `SERVE_FRONTEND` | Backend defaults to port 3000. Production mode enables Secure cookies and HTTPS origin checks. Set `SERVE_FRONTEND=true` only when serving a built frontend. |
| `LEGACY_OWNER_ID`, `LEGACY_GOOGLE_SUB` | Historical Phase 02 ownership migration inputs; do not rerun that command against converted Phase 04 data. |
| `MIGRATION_HOST` | Independently verified MongoDB hostname (including explicit port, if present); required when applying a development migration. |

On startup, the server creates authentication and custom exercise indexes and checks both ownership and workout-program migration readiness. If preparation is incomplete, authentication remains available and personal endpoints return HTTP 503 until the required migrations and restart. Development ownership migration passed on 17 December 2026 and workout-program migration passed on 21 December 2026. [Migration record](04-MIGRATION-STRATEGY.md#phase-04--workout-program-migration)

## 5. Frontend Environment

The frontend uses this API base for Google sign-in, onboarding and journal requests.

```env
VITE_API_BASE_URL=/api
```

## 6. Database Seeding

Skip seeding an existing verified catalog for routine startup. For a fresh development database, verify the target and follow the [catalog safeguards](17C-EXERCISE-LIBRARY.md) before running

```bash
npm run seed --prefix backend
```

Expected shared seed data:

- 288 shared exercises. The additive seed preserves matching slugs and IDs.

Create personal workout programs through the authenticated V2 program API, or copy a shared template. Seeding does not create personal workout programs. Legacy write endpoints return HTTP 410.

If a development database still has legacy workout-day documents, run `npm run migrate:workout-programs --prefix backend` for a read-only preview. Follow the backup, safety and application instructions in the [Phase 04 migration record](04-MIGRATION-STRATEGY.md#phase-04--workout-program-migration) before using `--apply`. Do not rerun the Phase 02 ownership migration on converted data.

## 7. Start Development Servers

Backend:

```bash
npm run dev --prefix backend
```

Frontend:

```bash
npm run dev --prefix frontend
```

Default URLs:

- Frontend: http://localhost:5173
- Backend: http://localhost:3000

For service-worker and offline checks, stop the frontend dev server, keep the local backend running and use the built app on the same origin.

```bash
npm run build --prefix frontend
npm run preview --prefix frontend -- --host localhost --port 5173 --strictPort
```

## 8. Quality Checks

```bash
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
npm run build --prefix backend
npm run test:coverage --prefix backend
npm run build:e2e --prefix frontend
npm run test:e2e --prefix backend
```

## 9. Development Rules

- Work inside GymTracker-v2.
- Never use production database credentials.
- Never commit `.env` files.
- Keep `.env.example` files free of secrets.
- Verify database targets before seeding.
- Test changes before committing.
- Do not merge into main without release approval.

## 10. Known Issues

Node.js may encounter MongoDB SRV DNS resolution errors. The existing backend database configuration uses custom DNS servers to address this issue.

## 11. Verification status

Live Google registration and authentication passed on 17 December 2026. On 21 December, the workout-program development migration, repeat preview, backend startup, local 676-test backend suite and all coverage thresholds passed. Implementation commit `7bf3b50` passed both CI workflows. The [Phase 17D audit](17D-RELEASE-AUDIT.md) records frontend integration, an isolated development restore and remaining live verification requirements. [Phase 04 verification](../../DEVELOPMENT_PROGRESS.md#phase-04--workout-plans-and-flexible-splits)
