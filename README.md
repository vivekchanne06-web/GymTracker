# GymTracker V2

A mobile-first workout journal with Google sign-in, personal plans, 288 shared exercises, private exercises, progress charts and offline workout recovery. Groq recommendations and Coach are optional.

[Deployment and rollback](DEPLOYMENT.md) · [Security and privacy](SECURITY.md) · [Development history](DEVELOPMENT_PROGRESS.md)

## Local setup

Use Node.js 24, npm 11, Git and a dedicated MongoDB development database. Run these commands from the V2 repository root.

```sh
npm ci --prefix backend
npm ci --prefix frontend
```

1. Create missing local environment files from [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example). Preserve existing secrets. Use `gymtracker_v2_dev` in the backend MongoDB URI.
2. Set `NODE_ENV=development`, `PORT=3000` and `SERVE_FRONTEND=false`. Set both `FRONTEND_URL` and `FRONTEND_ORIGINS` to `http://localhost:5173`. The frontend uses `VITE_API_BASE_URL=/api`.
3. Configure a Google web client with the local origin above. Set the backend client ID and secret. Register `http://localhost:3000/api/v1/auth/google/callback` and use that exact value for `GOOGLE_CALLBACK_URL`. Keep the optional Groq key on the backend.
4. For a fresh development database, verify the target before running `npm run seed --prefix backend`. This populates shared exercises. Existing verified catalogs need no routine reseeding.
5. Run each server command in its own terminal.

```sh
npm run dev --prefix backend
npm run dev --prefix frontend
```

Open [GymTracker](http://localhost:5173/) and check [API readiness](http://localhost:3000/ready). A 503 indicates missing database connectivity or incomplete ownership, program or session index setup. Inspect the backend logs before changing data.

For offline testing, stop the frontend development server and run the built PWA on the same origin. Keep the API running.

```sh
npm run build --prefix frontend
npm run preview --prefix frontend -- --host localhost --port 5173 --strictPort
```

## Verification

The [backend workflow](.github/workflows/backend-ci.yml) and [frontend workflow](.github/workflows/frontend-ci.yml) specify the CI environment. Browser tests require Chromium and disposable MongoDB. Run the E2E build before the browser suite.

```sh
npm run build --prefix backend
npm run test:coverage --prefix backend
npm run eval:regression --prefix backend
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
npm run build:e2e --prefix frontend
npm run test:e2e --prefix backend
```

## Existing data

Back up and rehearse restoration before any migration. For legacy data, inspect the [migration scripts](backend/src/migrations) and preview the relevant backend command without `--apply`. Verify the database host, ownership and expected counts. Never repeat the ownership conversion on converted data. Preserve exercise IDs, user-specific records and unsynced device journals. Historical migration instructions remain available in the [pre-cleanup archive](https://github.com/vivekchanne06-web/GymTracker/tree/be4a9fb/docs/v2).
