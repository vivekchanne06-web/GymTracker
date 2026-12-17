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

Both workspaces belong to the same Git repository. Phase 02 development is on `feature/v2-auth-user-management`.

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
| `LEGACY_OWNER_ID`, `LEGACY_GOOGLE_SUB`, `MIGRATION_HOST` | Migration inputs. Match the verified owner and Google subject for legacy data. Apply mode checks the host including an explicit port. |

On startup, the server prepares the authentication indexes and checks private collection ownership and indexes. If preparation is incomplete, authentication remains available and personal endpoints return HTTP 503 until migration and restart. The development database was migrated on 17 December 2026. [Migration record](04-MIGRATION-STRATEGY.md)

## 5. Frontend Environment

The existing frontend uses this API base. V2 Google sign-in redirects and onboarding screens still require frontend integration.

```env
VITE_API_BASE_URL=/api
```

## 6. Database Seeding

After verifying the development database connection:

```bash
npm run seed --prefix backend
```

Expected seed data:

- 101 exercises

Create personal workout days through the authenticated workout plan API.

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

Live Google registration and authentication, the V2 development database connection, the ownership migration, backend build and type checking passed on 17 December 2026. The backup restore dry-run passed. Actual restoration and production OAuth/HTTPS verification remain release requirements. [Full verification record](../../DEVELOPMENT_PROGRESS.md#phase-02-backend-verification)
