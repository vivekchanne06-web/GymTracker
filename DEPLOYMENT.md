# GymTracker release

The Render Blueprint configures a static frontend and a Node API. Connecting and applying it publishes both services. The first public release requires owner approval. Subsequent deploys follow successful CI checks on the connected release branch.

## Configuration

Use Node 24 and the package lockfiles. Supply the existing MongoDB database URI only to the API. Keep the atlas user scoped to the GymTracker database and configure network access for the API host. The server creates its required indexes at startup. Deployment never runs the seed command.

| Setting | Where | Value |
| --- | --- | --- |
| MONGO_URI | API secret | Private database URI |
| GYM_ACCESS_TOKEN | API secret | Generated at Blueprint setup. Retrieve it privately for the unlock screen |
| FRONTEND_ORIGINS | API | Exact HTTPS frontend origin, without trailing slash. Comma-separated for multiple origins |
| VITE_API_BASE_URL | Static site build | Public HTTPS API origin followed by /api |
| NODE_ENV | API | production |

The access token lives in memory for one page lifetime. Refreshing the page requires unlocking again. The frontend caches static application files. API reads and writes require connectivity. Token rotation takes effect after the backend restarts.

## Verify a release

1. Check both CI workflows for the release commit. The frontend workflow builds with a same-origin test endpoint and runs Chromium against a temporary MongoDB. Render rebuilds using the configured production API URL.
2. Check that the API root returns its health response. An unauthenticated GET to /api/profile should return 401. Use the UI over HTTPS to unlock and read the dashboard. Avoid write smoke tests against personal records.
3. Open /calendar directly, refresh it, and verify that the page loads. Inspect /manifest.webmanifest, the 192 and 512 pixel PNGs, and /sw.js. Open the app on Android Chrome and use Install app from the browser menu. Launch from the home screen, disconnect, and reopen. Training data requires a connection.
4. To roll back, redeploy the previous verified commit for both services, retaining the same database and environment variables. Close all app windows and reopen to activate the prior service worker once downloaded. No data migration is part of this release.

## Reproduce verification locally

Run npm ci in frontend and backend. Under frontend run npm run lint, npm test and npm run build. For the browser suite run npm run build:e2e under frontend and npm run test:e2e under backend. The dedicated browser build forces a same-origin test API and writes to dist-e2e. The suite starts its own authenticated API, disposable database, local static server, and temporary browser profile. Set CHROME_BIN to a Chromium executable when it is outside the default location. MongoMemoryServer accepts MONGOMS_SYSTEM_BINARY for an installed mongod when downloads are unavailable.

Under backend run npm run build and npm run test:coverage with GYM_AUTH_DISABLED=true and NODE_ENV=test. Production enforces authentication.

The frontend CI workflow also runs Lighthouse 12.8.2 against a local production dashboard with fixture data and uploads the JSON report as gymtracker-lighthouse. To repeat this locally, build the e2e frontend, install that Lighthouse version in a temporary directory, then run `node tests/audit.mjs <path-to-lighthouse/cli/index.js>` from frontend. Use CHROME_PATH to select a locally installed Chromium browser.

## Private access and device storage

The current deployment has separate static-site and API origins. Unlock uses a runtime bearer token. Keeping it in memory requires another unlock after a page reload or PWA relaunch. Password-manager autofill is supported. The access token belongs only in the API secret store and the unlock form. All Vite build variables are public.

A persistent single-user session would be reasonable if the UI and API can share one origin. Exchange the token over HTTPS for a short-lived random session ID in a host-only `Secure`, `HttpOnly`, `SameSite=Strict` cookie. Store a hash with an expiry on the server, check the request origin for writes, and revoke sessions on logout or token rotation. This is a future deployment choice. The current release retains bearer authentication and has no registration flow.

Workout drafts and the rest timer use tab-scoped session storage. Set, cardio and note drafts restore after a reload and unlock when the active session revision matches. The pending extra-exercise selection belongs to its workout until submitted. Finishing or cancelling clears the drafts. A new independent tab or lost browser storage cannot recover it. Offline launch opens the shell and requires reconnection to load the workout.

To capture the browser audit locally, set `GYM_SCREEN_DIR` to an absolute path outside the shipped frontend build before running the E2E suite. The images use disposable fixture records. The test simulates a second worker release and checks activation after the original client closes.
