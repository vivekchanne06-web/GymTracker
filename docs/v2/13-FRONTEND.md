# Phase 13 | Frontend integration

## Phase 13.1 update

See [Athletic Hybrid 2.0](13.1-DESIGN-SYSTEM.md) for current components, local assets, appearance, responsive layouts and verification. The following audit documents the original Phase 13 checkpoint.

## Audit and integration matrix

Baseline 5dacb80 includes ebc2364. Both npm locks were present. The browser still expected PIN login, a fixed time zone, legacy numbered plans and required body weight. Its overflow menu, color overrides and heading sizes were inconsistent with the V2 brief. React Router, Axios, native dialogs, Recharts, journal drafts and timestamp timer logic were reusable. Existing legacy workout reads are still available through the authenticated backend.

| Screen | /api/v1 contract |
| --- | --- |
| Welcome | auth/session, auth/google, auth/logout |
| Setup | onboarding, onboarding/complete, body-measurements, ai/consent |
| Today | dashboard, calendar, workouts/skip |
| Plan | workout-plans/programs, schedule/current and next, workout-templates |
| Library | exercises, alternatives, previous, progress, custom-exercises |
| Workout | workouts/start, active, session actions, exercises, sets, cardio, ai/recommendations |
| Completion | workout-history, summary, workouts/:id/feedback |
| Progress | analytics/workouts, muscle-groups, cardio, personal-records |
| Coach | ai/coach/questions, quota, answers, history/:question, proposals and decision |
| Profile | profile, preferences, auth/sessions, logout-all, account |
| Measurements | body-measurements, body-analytics/progress and composition |

Reschedule via workouts/skip. No global Coach transcript, editable proposal endpoint or synchronized timer controls. Use per-question history, accepted inactive draft edits and device-local countdowns respectively.

## Checklist

| Stage | Status | Evidence or limitation |
| --- | --- | --- |
| 01 Audit | Complete | Clean develop/v2, baseline below, development database ping |
| 02 API | Implemented | Credentialed versioned requests, cancellation and conflict handling |
| 03 Design | Implemented | Tokens, typography, theme, forms and feedback |
| 04 Assets | Partial | Local hero, logo, Buddy and schematic illustrations. Exercise-specific technique art remains open |
| 05 Shell | Implemented | Five tabs, sidebar, immersive workout |
| 06 Authentication | Partial verification | Cookie lifecycle tested with fixture login. No live Google account used |
| 07 Onboarding | Implemented | Server-backed profile steps, optional measurement, consent and template copy |
| 08 Today | Implemented | Server-selected plan, attendance, activity ring and recent sessions |
| 09 Plan | Implemented | Builder, templates, schedule, explicit activation |
| 10 Library | Implemented | Search, filters, private exercises and picker |
| 11 Workout entry | Implemented | Scheduled, freestyle, unscheduled and optional check-in |
| 12 Logging | Implemented | Tracking-specific fields, effort, notes, versioned writes |
| 13 Recovery | Implemented | Timer, substitution, reload and draft checks |
| 14 History | Implemented | Full and partial finish, feedback, corrections |
| 15 Analytics | Implemented | Ranges, workload, comparable strength profiles, cardio and history |
| 16 Muscle analysis | Partial verification | Front/back diagrams and primary/secondary counts. No independent anatomical review |
| 17 Coach | Implemented | Live catalog contract, consent, quota, history and provider fallback |
| 18 Proposals | Implemented | Explicit decision creates inactive draft or rejects |
| 19 Profile | Implemented | Preferences, sessions, export, account actions and measurement CRUD |
| 20 Responsive and accessibility | Partial verification | Chromium checks below. Assistive technology and device QA outstanding |
| 21 Performance and security | Partial verification | Build comparison, synthetic sessions, stale revision handling and PWA checks |
| 22 Automation | Implemented | Node tests and isolated Chromium journey. No external provider calls |
| 23 Visual QA | Partial verification | Representative captures and manual sampling |
| 24 Review | Closed | Approved PR #18 merged into develop/v2. Post-merge checks passed |

## Client and routes

Run Node 24 and npm ci in each package. Follow [development setup](02-DEVELOPMENT-SETUP.md) for backend configuration. Start npm run dev in each package. The development proxy forwards /api to localhost port 3000. Keep the browser origin in the backend allowlist. Only VITE_API_BASE_URL belongs in the browser build.

AccessGate checks auth/session and onboarding before mounting protected pages. Google uses a browser redirect. /auth/success returns through the route fallback. A 401 unmounts the journal. Session visibility checks detect changed cookies. The theme is device-local. Temporary workout fields in tab storage are keyed to a workout revision and cleared on lock or account change. AI readiness answers stay in the current form.

App.tsx lazy-loads pages. AppLayout routes Today (/), Plan (/plans), Workout (/workout), Progress (/progress) and Coach (/coach). Supporting routes include /profile, /measurements, /calendar, /exercises, /exercises/:slug, /history and /history/:sessionId. The active workout hides normal navigation. Minimize returns to Today without cancelling.

api/client.ts owns request envelopes, cancellation and per-action locks. Older feature hooks keep their service adapters. Reads are screen-local and refreshed after writes. There is no persistent response cache or automatic mutation retry. The client sends fresh idempotency keys for start and set creation on supported secure origins. A conflict requires reviewing the latest session before editing again. Browser Origin and credentialed cookies satisfy the backend mutation checks. Display values can use preferences while inputs label their actual units.

## Design and assets

index.css supplies system fonts, tabular numbers, 16–26 px corners, semantic light-dark colors, focus rings, safe areas, reduced motion and opaque navigation fallback. Blue #007AFF, deep #0055D4, sky #64D2FF and soft #E8F2FF complement light #F2F2F7 and dark #0B1019 backgrounds. components/ui contains form controls, native dialog sheets, status, structured data and Buddy. features holds setup, Coach, consent, recommendations, analysis, corrections and settings. Charts remain route-loaded.

| Asset | Origin and use |
| --- | --- |
| public/favicon.svg and icon-192/512.png | Original V2 dumbbell and separated sparkle. Maskable PNGs have full bleed. Final artwork approval pending |
| public/training.jpg | Generated for this project using OpenAI image generation, converted to local JPEG. Synthetic athlete, decorative use only. No external stock or hotlinks |
| components/ui/Kit.tsx and features/Body.tsx | Original inline vector Buddy, muscle maps and measurement locations. Schematic highlights indicate catalog metadata, never technique or diagnosis |
| Navigation icons | Existing lucide-react dependency, retain its bundled license |

## Data and AI boundaries

The dashboard uses the backend's local day. Calendar attendance treats partial work as attended. Session status distinguishes partial finishes. Rotation and rescheduling are server decisions. Muscle colors show relative primary working-set exposure within the selected range. Secondary exposure appears separately. A missing value cannot establish improvement. Custom workout ranges are limited to 366 days. Lifetime records use the unfiltered records endpoint.

The checked catalog has 36 entries across seven categories. The onboarding entry appears under Progress and goals to keep six visible groups. Questions and proposal requests require user actions. The quota endpoint reports the smaller remaining owner and shared windows, currently 5 per owner and 60 shared over rolling 24 hours. Workout generation uses separate controls and shares provider capacity. History is per question. Only backend evidence is shown and the browser renders text through React. Proposals can be edited in Plan after acceptance. Review and activation remain separate actions.

## Verification

Baseline on Node 24.18.0 included 1,468 backend tests across 79 files with 93.69% statement coverage, 680 AI regression tests across 26 files, 7 frontend tests and one Chromium journey. The AI suite overlaps the backend suite. A read-only ping of gymtracker_v2_dev succeeded. No migrations, development account edits, backend runtime changes or deployment were required. The browser tests use ephemeral MongoDB and synthetic identities.

Reproduce from the V2 root in PowerShell.

```powershell
npm run build --prefix backend
npm run test:coverage --prefix backend
npm run eval:regression --prefix backend
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
npm run build:e2e --prefix frontend
$env:GYM_SCREEN_DIR = Join-Path $env:TEMP "gymtracker-phase13"
npm run test:e2e --prefix backend
```

Chromium exercises Google redirect wiring with a loopback session issuer, onboarding, return login, private cookies, measurements, program creation and activation, strength and duration inputs, substitution, rest and workout pause, reload, full and partial finish, corrections, private library changes, analytics, consent, saved answers, proposal acceptance, target decisions, provider failure, revocation and PWA updates. The test intercepts Groq transport while retaining validation, consent and storage. It checks 320, 360, 375, 390, 412, 430, 768, 1024, 1440 and 1920 px widths and 844 × 390 landscape. It checks visible field labels, image alt presence, navigation order, horizontal overflow and touch reachability of Complete Set. Screenshot mode captures representative 390 and 1440 px views. Some alternate appearances use a temporary CSS theme override. These checks do not establish WCAG conformance.

### Local results and visual review

All 11 frontend tests and the single integrated Chromium journey passed. ESLint, TypeScript, production and browser-test builds passed. The browser journey completed in 53.25 seconds with screenshots enabled on Windows. Reload polling tolerates discarded Chromium execution contexts while retaining the timeout and all assertions.

Production JavaScript sizes from Vite in kB, with gzip in parentheses.

| Chunk | 5dacb80 | Phase 13 |
| --- | ---: | ---: |
| Entry | 344.08 (112.38) | 347.97 (114.65) |
| WorkoutPage | 22.16 (6.49) | 32.00 (9.40) |
| TrendChart | 412.90 (117.23) | 412.90 (117.22) |

The entry costs 2.27 kB more compressed. The chart remains a separate large download. These figures measure bundle size, not real device latency.

Representative synthetic captures include [Today](phase13-qa/dashboard-light-390.png), [program](phase13-qa/active-program-390.png), [set entry](phase13-qa/set-entry-390.png), [workout details](phase13-qa/workout-details-390.png), [muscle analysis](phase13-qa/muscle-analysis-390.png), [Coach](phase13-qa/coach-answer-390.png) and [desktop](phase13-qa/dashboard-1440.png). Sampled views show the compact navigation, field labels, sheet layout and desktop sidebar. The first mobile Welcome capture showed slight right-edge clipping despite passing overflow checks. Recheck on a physical phone.

## Post-merge verification

Phase 13 closed for development after [PR #18](https://github.com/vivekchanne06-web/GymTracker/pull/18) merged at 3a7e82a. The merged tree matched 6acd6f5. The [backend workflow](https://github.com/vivekchanne06-web/GymTracker/actions/runs/52458053677) and [frontend workflow](https://github.com/vivekchanne06-web/GymTracker/actions/runs/52458053712) passed, including backend test type checks and the Linux Chromium journey. The synthetic mobile dashboard scored 99 for performance, 100 for accessibility, 100 for best practices and 92 for SEO.

Local verification passed backend compilation, 1,468 tests with 93.69% statement coverage, 680 overlapping AI regression tests, frontend lint, 11 frontend tests, both client builds and the Chromium journey.

The loopback API returned 200 for health and 401 without credentials for session, dashboard, active workout, Coach questions and measurements. All six responses used no-store. Development ownership, program and session index readiness checks passed. In-memory comparisons of all 12 collections in gymtracker_v2_dev matched before and after these checks. No migrations or deployment ran.

## Open verification and Phase 14

Verify real Google redirects and expired-session behavior in the intended release environment. Test Safari, physical keyboards and screen readers, device zoom, long translated values and multi-device races. Browser coverage is selective across catalog combinations, destructive account operations, schedules, quota exhaustion, stale revisions and proposal rejection. The onboarding resume point is inferred from saved fields. Previous strength uses optional self-report text. The client does not claim precise cross-device countdown synchronization. Production capacity, billing, independent knowledge review, broader AI quality review and live recovery/program evaluations remain open.

Phase 14 owns offline queues, reconciliation and synchronization. The worker caches static shell assets only. Keep private APIs outside the cache. Revalidate ownership and version boundaries before adding durable offline data.
