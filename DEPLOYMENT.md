# GymTracker V1 — Deployment and Release Guide

For the unpublished V2 development build see [Phase 13](docs/v2/13-FRONTEND.md). Keep V1 configuration separate. The V2 client requires a trusted frontend origin and Google callback, an API base ending in /api/v1 and SPA fallback for deep links. No Phase 13 deployment is authorized.

**V1 only.** All PIN, signing-secret, cookie rotation, Render and rollback instructions below apply to the historical single-user application.

**V2 is not ready for public deployment.** Development OAuth and migration verification passed on 17 December 2026. Production OAuth, HTTPS and the other release requirements remain open. Use the V2 development setup for this branch. [V2 setup](docs/v2/02-DEVELOPMENT-SETUP.md) · [V2 public-release requirements](docs/v2/05-SECURITY-REQUIREMENTS.md#public-release-requirements)

This guide describes the single-origin GymTracker release: one Node.js web service serves the React PWA and Express API, backed by MongoDB. It covers preparation, local verification, Render configuration, release checks, Android installation, and rollback. Deployment is not implied by this document.

See [README.md](README.md) for the application architecture, features, data models, and API reference.

## 1. Production architecture

```mermaid
flowchart LR
    A[Android PWA or desktop browser] -->|HTTPS| B[Render Node web service]
    B --> C[Express static frontend and SPA fallback]
    B --> D[Express /api routes]
    D --> E[PIN and signed cookie middleware]
    E --> F[Controllers and services]
    F --> G[(MongoDB)]
    B --> H[Public /health endpoint]
```

The frontend uses the relative API base `/api`. No separate frontend hosting service or cross-origin production API is required. A single service builds both packages and starts Express from the backend package directory.

| Path | Purpose |
|---|---|
| `/` | Application shell and dashboard after authentication |
| `/api/*` | Protected application API and authentication endpoints |
| `/health` | Public process health response |
| `/manifest.webmanifest` | PWA metadata |
| `/sw.js` | Versioned application-shell service worker |
| `/assets/*` | Compiled static resources |

A successful `/health` response is a process-level check, not a comprehensive database readiness or application functionality test.

## 2. Prerequisites

- Node.js 24 and npm; use both committed package lockfiles.
- A dedicated MongoDB development database and a separate production database (or an existing intended production journal).
- A GitHub repository with the Backend CI and Frontend CI workflows.
- A Render account and access to the repository for the intended release branch.
- A private four-digit PIN and an independently generated signing secret.
- Chromium or Edge for browser tests, plus Android Chrome for device verification.

Do not commit `.env` files, actual credentials, database exports, personal measurement data, or generated test reports containing private records. Inspect the Git diff before pushing. Back up any existing journal before the first deployment.

## 3. Environment configuration

### Local development

Create the missing environment files from the corresponding `.env.example` files. Do not overwrite an existing environment file.

Example `backend/.env` (placeholders only):

```dotenv
PORT=3000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/gymtracker_dev
FRONTEND_ORIGINS=http://localhost:5173
SERVE_FRONTEND=false
GYM_AUTH_DISABLED=false
GYM_ACCESS_TOKEN=
GYM_SESSION_SECRET=
```

Example `frontend/.env`:

```dotenv
VITE_API_BASE_URL=/api
```

Generate a fresh signing secret:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the generated 64 hexadecimal characters to the private backend environment. Set `GYM_ACCESS_TOKEN` to your chosen four-digit PIN, preserving leading zeroes if applicable. Never use the PIN as the signing secret, and never put either value in a `VITE_` variable.

Vite proxies `/api` to the local backend at `http://localhost:3000`. Use the configured local development origin. Environment values in a terminal can override `.env` settings; reset them when switching between test, development, and production modes.

### Render production settings

| Variable | Value | Handling |
|---|---|---|
| `NODE_VERSION` | `24` | Runtime configuration |
| `NODE_ENV` | `production` | Required |
| `SERVE_FRONTEND` | `true` | Required for the single-origin application |
| `GYM_AUTH_DISABLED` | `false` | Required; production rejects bypass mode |
| `VITE_API_BASE_URL` | `/api` | Public frontend build setting |
| `MONGO_URI` | Private MongoDB connection URI | Secret; supply manually |
| `GYM_ACCESS_TOKEN` | Private four-digit PIN | Secret; supply manually |
| `GYM_SESSION_SECRET` | Fresh 64-character hex signing key | Secret; supply manually |
| `PORT` | Platform-assigned port | Let the hosting service supply it |
| `FRONTEND_ORIGINS` | Not required for same-origin production | Optional; do not use a wildcard |

Use separate development and production credentials where possible. If a credential was exposed in a chat, screenshot, commit, or log, rotate it before publishing.

## 4. MongoDB preparation

Create or select the intended database and a database user with only the permissions required by GymTracker, including creation of required indexes. Configure network access for the hosting service using the provider's supported outbound access configuration; avoid opening database access broadly just to resolve a connection failure.

Set `MONGO_URI` in the backend environment. For a **new, empty target database only**, initialize the exercise library and the four workout plans:

```sh
npm ci --prefix backend
npm run seed --prefix backend
```

Check the target database name before running the seed. The seed upserts exercise and plan records, so rerunning it can change existing catalog and plan definitions. It is not a migration tool or a replacement for a backup. Do not seed an existing journal as part of routine deployment. The server creates the workout-session indexes at startup; startup must succeed before releasing the application.

## 5. Local release verification (Windows PowerShell)

Run commands from the repository root unless noted. Stop existing development servers before starting the production server. Install dependencies if needed:

```powershell
npm ci --prefix frontend
npm ci --prefix backend
```

### Backend quality gates

```powershell
$env:NODE_ENV="test"
$env:GYM_AUTH_DISABLED="true"
$env:SERVE_FRONTEND="false"
npm run test:coverage --prefix backend
```

The automated tests use a disposable MongoDB database. Do not point a test fixture at the personal journal. Auth-specific tests explicitly enable authentication and use fake credentials. Coverage gates are statements ≥90%, branches ≥80%, functions ≥95%, and lines ≥90%. Review `backend/coverage/index.html` and the terminal summary. Do not lower thresholds to get a passing release.

### Frontend and browser verification

```powershell
$env:NODE_ENV="production"
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
npm run build:e2e --prefix frontend
npm run build --prefix backend

$env:NODE_ENV="test"
npm run test:e2e --prefix backend
```

The E2E build is written to `frontend/dist-e2e`; only `frontend/dist` is shipped. The browser suite uses a disposable database, a temporary browser profile, test PIN and signing key, and a local HTTP origin. It checks login, logout, refresh persistence, workout logging, responsive layouts, installability, service-worker updates, offline shell access, and theme restoration. It does not test the production HTTPS cookie configuration through the live host.

The first MongoMemoryServer run may download a large database binary. If that initial run times out, verify the download completed and rerun. Use `CHROME_BIN` for a non-default Chromium executable or `MONGOMS_SYSTEM_BINARY` for a compatible installed MongoDB test binary.

### Lighthouse audit

```powershell
npm install --prefix "$env:TEMP\gymtracker-audit" --no-save lighthouse@12.8.2
Push-Location frontend
$env:NODE_ENV="production"
node tests/audit.mjs "$env:TEMP\gymtracker-audit\node_modules\lighthouse\cli\index.js"
Pop-Location
```

The audit uses local dashboard fixtures and a mocked authentication session. It does not expose a bypass in production or measure the actual Render cold-start experience. The report is `frontend/dist-e2e/audit/lighthouse.json`. Review actual performance, accessibility and best-practices scores and check that the audited page is the dashboard rather than an error or login screen. SEO is secondary for this private application.

### Local single-origin production smoke test

Use a development or dedicated smoke-test database and private test credentials in `backend/.env`, not an unintended production database.

```powershell
$env:NODE_ENV="production"
$env:SERVE_FRONTEND="true"
$env:GYM_AUTH_DISABLED="false"
$env:PORT="3000"
npm start --prefix backend
```

Open `http://localhost:3000` (use this exact local production origin). Verify `/health`, the lock screen, PIN login, dashboard, refresh, deep-link navigation and logout. In a separate terminal:

```powershell
curl.exe -i http://localhost:3000/health
curl.exe -i http://localhost:3000/api/profile
```

Expected: HTTP 200 for health and 401 for an unauthenticated profile request. Stop the server after verification. Clear temporary overrides in the original shell before resuming development:

```powershell
Remove-Item Env:NODE_ENV,Env:SERVE_FRONTEND,Env:GYM_AUTH_DISABLED,Env:PORT -ErrorAction SilentlyContinue
```

## 6. Render Blueprint

The intended repository-root `render.yaml` describes one web service. Compare the actual local file with this configuration before releasing:

```yaml
services:
  - type: web
    name: gymtracker
    runtime: node
    plan: free
    buildCommand: npm ci --prefix frontend --include=dev && npm run build --prefix frontend && npm ci --prefix backend --include=dev && npm run build --prefix backend
    startCommand: npm start --prefix backend
    healthCheckPath: /health
    autoDeployTrigger: checksPass
    envVars:
      - key: NODE_VERSION
        value: "24"
      - key: NODE_ENV
        value: production
      - key: SERVE_FRONTEND
        value: "true"
      - key: GYM_AUTH_DISABLED
        value: "false"
      - key: MONGO_URI
        sync: false
      - key: GYM_ACCESS_TOKEN
        sync: false
      - key: GYM_SESSION_SECRET
        sync: false
      - key: VITE_API_BASE_URL
        value: /api
```

Keep the build working directory at the repository root. The npm prefix start command runs the backend package; its static frontend path resolves to `../frontend/dist`. Installing development dependencies during the build is intentional because the TypeScript and Vite build tools are dev dependencies. Never run the seed script in the build or start command.

## 7. Release procedure

1. Complete all local tests and review coverage and Lighthouse reports.
2. Inspect `git status --short`, `git diff --stat`, `git diff`, and staged changes. Confirm secrets, build artifacts, coverage reports, and private data are excluded.
3. Commit and push the intended release to GitHub. Review both workflows for the same commit; do not rely on passing checks from an earlier release.
4. Obtain owner approval for the first public deployment and resolve the security concerns in section 9. In Render, create or update the Blueprint using the repository and intended branch. Review the proposed service and configuration before applying it.
5. Supply the three private environment values through Render's secret configuration, not GitHub source files. Confirm the database and branch before deployment.
6. Inspect build and startup logs. Verify the deployed revision, `/health`, frontend loading, and authenticated API behavior. Keep the previously verified release information for rollback.

The intended automatic deployment policy is `checksPass`. Verify the effective Render setting and required GitHub checks rather than assuming all CI failures will prevent every kind of deployment. Manual deployment or configuration changes must also be reviewed. If migrating from a previously deployed two-service architecture, retain the old service until the new deployment and rollback strategy are verified; do not delete resources blindly.

## 8. GitHub Actions and release evidence

| Workflow | Responsibilities | Evidence |
|---|---|---|
| Backend CI | Node 24, dependency install, compilation, integration and unit tests, coverage thresholds | `backend-coverage-report` |
| Frontend CI | Lint, unit tests, production and E2E builds, Chromium tests, Lighthouse | `gymtracker-lighthouse`, `gymtracker-browser-test-build` |

Keep database and authentication secrets out of CI fixture configuration. The automated test setup supplies disposable databases and test credentials. For each release, record the commit SHA, CI result, measured coverage, Lighthouse report, and deployment verification outcome. Do not invent results.

## 9. Authentication and security limitations

GymTracker is a single-user journal, not a multi-tenant authentication platform. It exchanges a PIN for a signed, host-only session cookie named `gym_session` with a 30-day expiry. The cookie is `HttpOnly`, `SameSite=Strict`, and `Secure` in production. Protected API requests require a valid cookie; writes check the request origin. Private API responses use `Cache-Control: no-store`. Production serves the frontend with a content security policy and additional security headers.

**Important: do not treat this as strong public-facing authentication.** Four decimal digits provide only 10,000 possible combinations. The chosen 20-attempt limit and two-minute lockout are process-local; restarts reset the counters, and global lockouts can deny access to the owner. Even without restarts, exhaustive guessing is practical over time. Prefer a stronger credential with durable rate limiting, or a private access gateway that protects the entire origin, before exposing sensitive fitness records on a public URL. Keep HTTPS enabled; an unlisted public URL is not private access control.

Logout clears the cookie in the current browser. The stateless implementation cannot revoke an individually copied cookie. Rotate the PIN or signing secret and restart the service to invalidate all existing signed sessions. Closing a tab does not log the user out. Reopening while offline cannot verify a session and shows the locked shell.

Never use real credentials in screenshots, examples, test fixtures or logs. Do not disable auth on the deployed service. The service worker caches static assets only, not private API responses. Session storage may contain unsaved workout drafts on the device; a shared or compromised device remains a privacy risk.

## 10. Hosted production verification

Use the real HTTPS service origin in place of the placeholder below:

```powershell
$base = "https://YOUR-SERVICE.onrender.com"
curl.exe -i "$base/health"
curl.exe -i "$base/api/profile"
curl.exe -i "$base/manifest.webmanifest"
curl.exe -i "$base/sw.js"
```

| Check | Expected behavior |
|---|---|
| Health | 200, no secrets in response |
| Private API without cookie | 401 |
| Unknown authenticated API path | API 404, not SPA HTML |
| Root and deep link | Frontend shell; `/calendar` refresh works |
| Correct PIN | Dashboard loads |
| Wrong PIN | Login rejected; avoid repeated guesses on the live journal |
| Session cookie | HttpOnly, Secure, SameSite Strict; never copy its value into reports |
| Refresh or new tab | Authenticated while the session remains valid |
| Logout and refresh | PIN screen returns |
| Service worker | Registered over HTTPS; private API responses are not cached |
| Frontend headers | Expected CSP, no-sniff and referrer policy |
| Live dashboard | Reads intended database records correctly |

Use browser developer tools to inspect cookie attributes and cache entries without disclosing values. Avoid destructive live tests or creating fake workouts in the personal journal. The full mutation workflow is covered by disposable-database tests; if production write testing is needed, use an explicitly approved test record or a separate staging database.

## 11. Android PWA installation and verification

After the hosted release is verified:

1. Open the deployed HTTPS address in Android Chrome.
2. Unlock using your private PIN.
3. Use the app's Install GymTracker control if offered, or Chrome's Install app/Add to Home screen menu (wording and availability may vary).
4. Launch from the new home-screen icon. Confirm the dashboard, navigation, theme, and session persistence after closing and reopening.
5. Confirm the cached shell opens without network connectivity. It must not display private data from an unverified session or accept offline writes. Reconnect and unlock or resume as required.
6. Check touch targets, keyboard inputs, scrolling, rest timer, and workout draft restoration on the actual device.

Service-worker updates wait until old controlled clients close. Close all windows for the installed app and reopen after the new worker downloads. Clearing site data or uninstalling can remove local preferences and unsaved drafts; saved workouts remain in MongoDB. Do not clear browser storage casually during an active workout.

## 12. Rollback and maintenance

- Keep the commit SHA and configuration of the last verified deployment. Redeploy that revision using Render's available rollback or deployment controls if the new release fails.
- Preserve the intended MongoDB database and private environment variables. An application rollback is not a database rollback. If reverting across the bearer-to-cookie architecture change, review the old configuration and authentication compatibility first; do not assume the old version can use the new PIN and environment unchanged.
- Recheck `/health`, authentication, protected routes, dashboard data and the service-worker version after rollback. Close controlled app windows to activate the downloaded worker.
- Back up MongoDB before schema, catalog, or plan changes. Test restoration separately; do not overwrite a live database to test a backup.
- Review dependency updates and rotate exposed credentials. Monitor startup errors, failed authentication, database connectivity and hosting resource limits. Avoid logging PINs, session cookies, connection URIs, or sensitive fitness data.

The free hosting configuration may involve idle spin-down, cold starts and resource limitations. Actual performance and service availability depend on the hosting plan and provider policies. A PWA shell being cached does not make the private API available offline.

## 13. Troubleshooting

| Symptom | What to check |
|---|---|
| Root returns API JSON instead of the frontend | Verify `SERVE_FRONTEND=true`, correct process environment, and compiled frontend path |
| Startup fails because frontend build is missing | Build frontend first; use `npm start --prefix backend` from the repository root |
| Login returns 403 | Exact origin, host, HTTPS, JSON content type and reverse-proxy configuration |
| Login works but refresh returns to lock screen | Cookie attributes, HTTPS, browser cookie settings, expiry, session secret consistency and network connectivity |
| Login returns 429 | Configured login lockout; respect the `Retry-After` header; do not attempt to circumvent it |
| Login repeatedly returns 401 | Verify PIN and signing key configuration privately, and check whether credentials were rotated |
| MongoDB startup fails | URI, database credentials, network access, DNS, and required index creation |
| E2E times out on first run | MongoDB binary download and browser availability; rerun after successful download |
| Service worker never controls E2E page | Build with `NODE_ENV=production`, check generated `sw.js`, registration and browser console |
| Old PWA version remains installed | Check waiting service worker; close all controlled clients and reopen |
| Offline launch shows the PIN screen | Expected: authentication verification needs the online API |
| Lighthouse measures login or an error page | Verify `/api/auth/session` and `/api/dashboard` fixture handlers in the local audit server |
| Deep-link refresh returns 404 | Verify production SPA fallback serves HTML navigation routes, not unknown API or asset paths |

## 14. Release checklist

- [ ] Latest backend coverage passes all configured thresholds.
- [ ] Frontend lint, unit tests, and both production builds pass.
- [ ] Browser E2E suite including logout and offline shell passes.
- [ ] Actual Lighthouse dashboard report reviewed.
- [ ] README, deployment documentation, environment examples and Blueprint agree.
- [ ] Git diff reviewed; no secrets or private data committed.
- [ ] Both GitHub Actions workflows pass for the release commit.
- [ ] Database backup and correct database target verified.
- [ ] Public-access security limitations resolved or private access configured.
- [ ] Owner approves deployment and reviews Render configuration.
- [ ] Hosted HTTPS smoke tests and cookie inspection pass.
- [ ] Android installation and real-device checks pass.
- [ ] Rollback revision and configuration recorded.

This checklist is intentionally unchecked: mark each item using current release evidence rather than assuming previous local success establishes production readiness.
