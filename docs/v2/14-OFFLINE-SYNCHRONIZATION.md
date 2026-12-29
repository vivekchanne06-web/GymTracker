# Phase 14 — offline workout storage and synchronization

## Using the journal

Sign in online, finish onboarding and open Today. Allow the first worker installation, catalog and schedule requests to complete. The production build precaches the static release including lazy routes, fonts, bundled art and icons. Vite dev mode does not install this worker. Updates wait for old clients to close. Authentication paths, OAuth parameters and API requests stay outside the shell cache.

The Workout page can start freestyle or the available cached scheduled day. The preview must match today's date in the account timezone. Future scheduled days and choosing a different program day require a connection. The first 200 catalog entries include the shared library and available custom exercises. Search works over the cached subset. Program, schedule and history screens show available reads. A saved recommendation can be viewed with its cache time after opening it online. New AI generations, consent changes, account operations, program changes, profile edits, measurement submissions, custom exercise edits and integrations remain online only. No AI jobs are queued.

The status above the page distinguishes a device save, a draft and a server acknowledgement. Expand it to see the last upload time, retry or export the affected workout. If a conflict occurs, review the server workout and History. Keep the device copy for further logging or export it as JSON before confirming **Use server version**. That explicit choice discards the affected local queue and snapshot. It cannot undo operations already committed to the server. Manual reconciliation of exported values may be necessary. There is no automatic merge of incompatible records.

## Audit and design

The existing React hook serialized mutations through Axios and blocked editing after uncertain responses. Drafts and timer deadlines lived in session storage. The service worker already fingerprinted compiled files and waited for activation. MongoDB already enforced one active workout and scheduled occurrence uniqueness, with Mongoose optimistic concurrency, start keys and add-set keys. These did not cover durable replay of every edit.

The new path keeps the original UI, workout routes and server-side validators. The browser projects edits into a local workout and enqueues the corresponding command before notifying React. Positions are meaningful only at the exact expected revision. Local exercise and set IDs stabilize forms, while the server assigns its own nested IDs. Workout IDs are stable across devices and history links. Draft fields, selected extra exercise and rest deadlines are device-only. The timer uses wall-clock deadlines or paused remaining time.

### Browser storage

The idb package exposes native IndexedDB transactions and their completion promises. Database `gymtracker-v2` has an additive upgrade from version 1 (context and journal) to 2 (cache plus owner index). Tabs close connections on version change. The test-only fake-indexeddb package exercises upgrades and failed writes.

| Store | Key and policy |
| --- | --- |
| context | Current account ID and offline access deadline only |
| journal | One record per owner containing active snapshot, draft fields, completed pending records, ordered commands and last acknowledgement |
| cache | Owner and request key, indexed by owner. Fixed allowlist of reads, up to 40 recent history, exercise detail and parameterized entries per owner |

Read/write transactions check the current account, compare the local revision and commit the snapshot and outbox together. Each command includes an ID, owner, workout, path, method, event time, payload, expected revision for edits, attempt count and next retry time. FIFO order supplies dependencies. A blocked head pauses later workouts. In-flight operations remain queued until acknowledged, so a crash needs no lease repair. This design rewrites the owner journal on edits and is intended for ordinary training volumes. Very long disconnected periods increase write cost. Cache cleanup never prunes this record. A failed write surfaces an error. When the database cannot open the app falls back to online operations.

### Replay and conflicts

On open, foreground, reconnect, every 30 seconds while visible and manual retry, the client checks the queue. Web Locks serialize drains where available. BroadcastChannel sends account changes and invalidations. Without these optimizations revision checks, atomic local transactions and server receipts still apply. The browser verifies the live session before uploading. Server middleware checks the authenticated account on each request. A failed or lost response retains the command. Network errors, 408, 429 and 5xx use exponential delay with jitter and a six-attempt automatic limit. Reconnect or manual retry can restart transient retries. Validation failures stop automatically. Missing or changed records, schedule mismatches and another active workout need review.

The server rebuilds scheduled workouts at the original event time and compares the plan fingerprint. Active sessions keep their original plan snapshot. New exercise references go through the owner's catalog checks. Completion, partial completion and rotation use the existing lifecycle and scheduled-date rules. See [API](06-API-CONTRACTS.md) and [storage](03-DATABASE-DESIGN.md). No MongoDB migration, index change, seed or development record rewrite is required.

### Privacy and limits

Offline access is restricted to the last verified account until the earlier of session expiry and 24 hours since verification. A server rejection or logout locks access and clears the read cache. Pending workouts remain scoped to the original account. Sign back in as that user to resume. Account deletion can prevent future recovery. Export before deleting. Offline devices cannot observe remote revocation immediately. Browser storage is accessible to anyone controlling the browser profile and to same-origin scripts. It is not an encrypted vault. Use a private device, protect exports, and sign out before sharing. Credentials, OAuth tokens, request headers and provider keys are excluded from IndexedDB.

Persistent storage is requested where available. Browsers can deny it, evict data or clear private sessions. Clearing site data destroys unsynced records. Keep the app open to sync. No background execution, installed-device behavior or persistence guarantee is assumed.

## Local verification

Used disposable MongoDB instances, synthetic accounts, an isolated Chromium profile and simulated provider responses. The development and production databases were not used.

- Backend build and TypeScript including tests passed. Coverage run with three workers passed 1,470 tests across 79 files. Statements 93.59%, branches 89.42%, functions 97.74%, lines 95.16%.
- AI regression passed 680 tests. Frontend unit tests passed 15 tests including upgrade, transaction failure, stale concurrent writer, ownership, expiration and offline completion. ESLint and production and E2E builds passed.
- Chromium exercised an offline scheduled start, set substitution, edits and timer recovery after clearing tab storage and leaving the origin, offline completion, a dropped successful finish response and unique history. A freestyle session started online and finished offline. A pending workout survived an update with upload failures, offline reload, cookie removal, lockout and reauthentication.
- API integration covered competing starts, concurrent retries, repeated completion, changed payload, stale revisions, missing records, unavailable exercise, changed schedule, second session history and next-day rotation.
- Browser emulation and separate authenticated API sessions are not physical-device verification. Installed PWA relaunch, operating-system termination, real multi-device operation, private browser limits and storage eviction still need device testing.

## Post-merge verification

On 29 December 2026, [PR #21](https://github.com/vivekchanne06-web/GymTracker/pull/21) merged into `develop/v2` at [435690b](https://github.com/vivekchanne06-web/GymTracker/commit/435690ba038beaf396b54f656baa2f20349923ca). Its Git tree matched approved head `60ae601` exactly.

| Check on the merge | Result |
| --- | --- |
| [Backend CI](https://github.com/vivekchanne06-web/GymTracker/actions/runs/52513263790) | Passed 1,470 tests in 79 files. Coverage was 93.60% statements, 89.42% branches, 97.74% functions and 95.18% lines. |
| [Frontend CI](https://github.com/vivekchanne06-web/GymTracker/actions/runs/52513263811) | Passed lint, 15 tests, production and E2E builds and the Chromium journey. The synthetic mobile dashboard scored 98 performance, 100 accessibility, 96 best practices and 92 SEO. |
| Local builds and tests | Backend build and TypeScript including tests, frontend lint, 15 tests, both frontend builds and the isolated Chrome journey passed. Retrieval evaluation and the overlapping 680-test AI regression subset passed. |
| Offline recovery and replay | Chrome passed cached scheduled start, offline edits, navigation and reload recovery, interrupted finish replay with one completed record, freestyle completion, worker update with pending data, expired authentication and same-account recovery. |

The loopback server returned 200 for health and 401 without credentials for session, dashboard, active workout, scheduled preview, history, exercises, Coach questions, measurements and workout start. All ten responses included `Cache-Control: no-store`. Ownership, program and session index readiness checks passed. Before and after comparisons of raw documents ordered by ID matched across all 12 collections in `gymtracker_v2_dev`. No migrations or index writes ran.

The first local post-merge Chrome run logged one `Unexpected API error GET` while all assertions passed. Two further runs with diagnostic logging passed without reproducing the message. It was absent from the hosted frontend log. The endpoint and cause remain unconfirmed.

Phase 14 is closed for development. The physical-device checks above remain open. No public deployment or Phase 15 work was performed.
