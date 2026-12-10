# GymTracker

GymTracker is a private training journal for a rotating four-day split. Start the next workout, log sets and optional cardio, and review your training history, attendance and measurements. The calendar uses India time. The React frontend can be installed as an Android PWA. Express and MongoDB store the journal.

## Local development

Use Node.js 24 and a local MongoDB instance. From the repository root, run `npm ci --prefix backend` and `npm ci --prefix frontend`.

1. For a fresh checkout, copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`. Preserve existing environment files.
2. Set `MONGO_URI` to a dedicated development database. Generate a private access token with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and place it in the backend environment only.
3. For a **new, empty development database**, run `npm run seed --prefix backend` to load exercises and workout plans. An existing journal needs no seed operation.
4. Run `npm run dev --prefix backend` and `npm run dev --prefix frontend` in separate terminals. Open the Vite address, normally `http://localhost:5173`, and enter your token. If the frontend port changes, update the API's `FRONTEND_ORIGINS` accordingly.

## Testing and releases

Frontend checks are `npm run lint --prefix frontend`, `npm test --prefix frontend` and `npm run build --prefix frontend`. Set `NODE_ENV=test` and `GYM_AUTH_DISABLED=true` for the backend coverage suite. The backend and browser suites start disposable databases. The production PWA caches its application shell. Reading or saving journal records needs an online API.

[Deployment configuration and end-to-end tests](DEPLOYMENT.md) · [Development progress](DEVELOPMENT_PROGRESS.md)
