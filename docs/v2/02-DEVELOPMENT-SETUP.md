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

Both workspaces belong to the same Git repository.

## 3. Install Dependencies

```bash
npm ci --prefix backend
npm ci --prefix frontend
```

## 4. Backend Environment

Create `backend/.env`:

```env
PORT=3000
NODE_ENV=development
MONGO_URI=<V2_DATABASE_URI>
GYM_ACCESS_TOKEN=<PRIVATE_DEV_PIN>
GYM_SESSION_SECRET=<PRIVATE_SESSION_SECRET>
GYM_AUTH_DISABLED=false
SERVE_FRONTEND=false
```

Database: `gymtracker_v2_dev`

Use the separate V2 Atlas cluster only.

## 5. Frontend Environment

Create `frontend/.env`:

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
- 4 workout plans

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

## 11. Verification Status

- Development database: Connected
- Database seeding: Passed
- Backend startup: Passed
- Frontend startup: Passed
- Application functionality: Developer verified
- Production deployment branch: Confirmation pending
- Backup restoration details: Confirmation pending