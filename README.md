# GymTracker

V2 Phase 15 adds [manual daily activity](docs/v2/15-HEALTH-ACTIVITY-INTEGRATION.md) on Today and optional goals in Profile. External health sync is disabled.

V2 development uses Google sign-in and private training journals. See the [Phase 13 frontend guide](docs/v2/13-FRONTEND.md) for setup, screen contracts, visual QA and remaining release checks. The [Phase 13.1 design guide](docs/v2/13.1-DESIGN-SYSTEM.md) covers appearance, responsive behavior and browser verification. V1 remains the public version.

**A mobile-first fitness journal for strength, cardio and body measurements.**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-47A248?logo=mongodb&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![PWA](https://img.shields.io/badge/Android-PWA-5A0FC8)

## V2 development status

[Local setup](docs/v2/02-DEVELOPMENT-SETUP.md) · [Release audit](docs/v2/17D-RELEASE-AUDIT.md) · [Device checklist](docs/v2/17D-PHONE-TESTS.md)

Phase 17D engineering work is integrated on develop/v2. Public release remains blocked. The phase notes below describe historical milestones.

GymTracker V2 has a verified development backend for Google sign-in, revocable MongoDB-backed device sessions, account-scoped fitness records, resumable onboarding, a 288-entry shared exercise library and private exercises.

**Execution Phase 07 — AI-powered workout recommendations (backend, closed).** Groq SDK with `openai/gpt-oss-120b` on the free tier; optional consent-gated, evidence-validated recommendations, versioned history, per-option decisions and linked actual outcomes. Manual tracking remains independent. No frontend implementation or paid infrastructure. PR #12 merged at `b435392`; hosted regression, both controlled live probes and owner-reported development startup/record preservation verified. See the [AI API contract](docs/v2/06-API-CONTRACTS.md#phase-07--recommendation-rest-api) and [development progress](DEVELOPMENT_PROGRESS.md#phase-07--ai-powered-workout-recommendations).

**Execution Phase 10 — RAG Expansion & Retrieval Optimization (closed).** [Evidence, evaluation and maintenance](docs/v2/10-RAG.md). [PR #15](https://github.com/vivekchanne06-web/GymTracker/pull/15) merged at `531f0d8`. The coach now covers 36 questions with 17 curated references.

**Execution Phase 09 — Guided AI Coach & Advanced Personalization (closed).** [Backend API, consent, quota and index setup](docs/v2/09-GUIDED-COACH.md). [PR #14](https://github.com/vivekchanne06-web/GymTracker/pull/14) merged into `develop/v2` at `c90d7fa`. Existing AI users must review the new disclosure before using AI again. Manual tracking remains available.

**Execution Phase 08 — Performance & infrastructure optimization (closed).** See [performance verification](DEVELOPMENT_PROGRESS.md#phase-08--performance--infrastructure-optimization). Existing modular monolith and database preserved. Isolated synthetic benchmarks cover 10/25/50/100 concurrent users and 0/20/250/1,000 history sizes, with mock AI only. Run `npm ci --prefix backend`, then `cd backend && npm exec vitest run -- --config scripts/performance.config.ts` on Linux with disposable MongoDB available. Hosted [performance workflow](.github/workflows/performance.yml) compares the pinned baseline and changes; no production or development credentials needed. Redis and background jobs deferred. PR #13 merged at `b982cef`; post-merge backend and frontend CI (frontend passed on rerun), controlled live probes and owner-reported development smoke/record preservation verified. No production capacity claim.


Phase 06 merged in PR #10 at `440bf2f`; follow-up PR #11 at `4d9d62c` passed both post-merge workflows. The supplied closure record reports successful development verification; this phase did not re-access those personal records. See the [calculation guide](docs/v2/08-ANALYTICS.md).

Phase 05 merged into `develop/v2` in [PR #9](https://github.com/vivekchanne06-web/GymTracker/pull/9) at `4c6f0cd`. Both post-merge workflows, the development database checks and the same-day workout smoke test passed. The frontend remains unchanged in Phase 07.

[Development verification](DEVELOPMENT_PROGRESS.md#phase-06--progress-and-analytics) · [V2 development setup](docs/v2/02-DEVELOPMENT-SETUP.md) · [Tracking API](docs/v2/06-API-CONTRACTS.md#phase-05--workout-tracking) · [Roadmap](docs/v2/ROADMAP.md)

## V1 application reference

The rest of this README documents the historical single-athlete application and its PWA. Its four-day split, Sunday rest rule, PIN screen, stateless cookie, environment variables and deployment steps apply to V1 only. V2 uses Google sign-in and resumable onboarding.

## Table of Contents

- [Project Motivation](#project-motivation)
- [Features](#features)
- [Workout Split and Training Rules](#workout-split-and-training-rules)
- [Application Flow](#application-flow)
- [System Architecture](#system-architecture)
- [Technology Stack](#technology-stack)
- [Folder Structure](#folder-structure)
- [Pages and Navigation](#pages-and-navigation)
- [Database Design](#database-design)
- [REST API Reference](#rest-api-reference)
- [Authentication and Security](#authentication-and-security)
- [Local Setup](#local-setup)
- [Environment Variables](#environment-variables)
- [Production Build](#production-build)
- [Progressive Web App](#progressive-web-app)
- [Testing and Quality Assurance](#testing-and-quality-assurance)
- [CI/CD and Deployment](#cicd-and-deployment)
- [Troubleshooting](#troubleshooting)
- [Limitations and Future Improvements](#limitations-and-future-improvements)
- [Author](#author)

## Project Motivation

Many workout trackers require rigid weekly schedules or manual selection of an entire workout before each session. GymTracker was created to make training more flexible while preserving a reliable historical record.

The primary goals are to:

- Support fat loss, muscle development, strength, endurance and calisthenics through consistent tracking.
- Make it possible to open the application and immediately start the next planned workout.
- Adapt to busy gym equipment without losing the intended muscle-group focus.
- Record what actually happened during training rather than enforcing a fixed set of exercises or repetitions.
- Provide useful progress and attendance feedback without adding unnecessary complexity.
- Offer a mobile-friendly journal that can be installed directly from the browser.

## Features

| Module | Capabilities |
| --- | --- |
| Dashboard | Today's training status, active workout, next workout plan, attendance, recent training and body progress summaries |
| Workout plans | Four-day rotating split, predefined exercise slots, set counts, rep or duration ranges and rest targets |
| Exercise library | Search/filter exercises, muscle groups, equipment, tracking types, alternatives and individual exercise details |
| Active workout | Start or resume, log weight/reps/duration, complete or undo sets, add/remove sets, replace or skip exercises, add extra exercises and reorder them |
| Cardio | Optional cardio segments with activity type, intensity, duration and relevant equipment metrics |
| Rest timer | Start, pause and resume a rest timer; restore its deadline after navigation or reload |
| Draft recovery | Preserve unfinished workout inputs, notes, cardio inputs and pending extra-exercise selection in the same browser tab |
| Attendance | Indian-time calendar, automatic Sunday rest days, manual skips, cancelled workouts and inferred missed days |
| History | Paginated workout history, completed/skipped/cancelled filters, workout details and summaries |
| Exercise analytics | Previous exercise performance, progress over time and personal records |
| Body measurements | Record, view, update and delete weight and optional body measurements |
| Body analytics | BMI, body-fat estimate, fat mass, lean mass, waist-to-height ratio and target progress when sufficient inputs exist |
| Profile | Personal details, height, fitness goals, target weight, target waist and training frequency |
| User interface | Responsive desktop sidebar, mobile navigation, dark/light/system themes and touch-friendly controls |
| Access control | Four-digit PIN, signed session cookie, persistent login, logout and login attempt limiting |
| PWA | Browser installation, versioned application-shell cache and controlled service-worker updates |

## Workout Split and Training Rules

The seeded plans use the following order:

| Split day | Workout |
| --- | --- |
| 1 | Chest + Shoulders |
| 2 | Back + Rear Delts |
| 3 | Legs + Abs |
| 4 | Biceps + Triceps + Forearms |

After Day 4 is completed, the rotation returns to Day 1.

```mermaid
flowchart LR
    D1[Day 1: Chest + Shoulders] --> D2[Day 2: Back + Rear Delts]
    D2 --> D3[Day 3: Legs + Abs]
    D3 --> D4[Day 4: Arms]
    D4 --> D1
```

### Rotation behavior

- The first workout starts on Day 1.
- The next split day is calculated from the most recently **completed** workout, not the weekday.
- Skipping or cancelling a workout does not advance the split.
- An unfinished workout can be resumed rather than creating a duplicate active session.
- Sunday is a rest day according to `Asia/Kolkata`.
- Starting a new workout is blocked when today's workout is already completed or manually skipped, or when today is a rest day. An existing active workout is returned first.
- At least one completed set is required to finish a workout.

### Attendance statuses

| Status | Meaning |
| --- | --- |
| Ready | Today's workout is available to start. |
| In Progress | A workout session is active. |
| Completed | Training was finished successfully. |
| Skipped | Training was manually skipped, optionally with a reason. |
| Automatically Skipped | A past non-rest day has no qualifying workout record. |
| Cancelled | An unfinished workout was cancelled. |
| Rest Day | Scheduled Sunday rest day. |

The attendance calendar displays up to the most recent 30 calendar days, starting no earlier than the first recorded session. Automatically skipped days are derived when the calendar is calculated; they do not require a background scheduler or a separate database record. A cancellation today may leave the day ready for another attempt.

## Application Flow

### 1. Authentication and dashboard

```mermaid
flowchart TD
    A[Open GymTracker] --> B[Check session cookie through API]
    B --> C{Valid session?}
    C -->|Yes| F[Load dashboard]
    C -->|No| D[Show PIN lock screen]
    D --> E{Correct PIN and session verified?}
    E -->|No| D
    E -->|Yes| F
    F --> G[View training status and next workout]
    F --> H[History, calendar, progress and profile]
    H --> I[Logout from profile]
    I --> D
```

An internet connection is required to verify a session. Refreshing or reopening the application while online normally restores access using the existing cookie, without requiring the PIN again.

### 2. Workout lifecycle

```mermaid
flowchart TD
    A[Open dashboard] --> B{Active workout exists?}
    B -->|Yes| F[Resume active workout]
    B -->|No| C{Eligible training day?}
    C -->|No| D[Display current day status]
    C -->|Yes| E{Start or skip?}
    E -->|Skip| S[Record skipped workout]
    E -->|Start| P[Load next split and exercise slots]
    P --> F
    F --> G[Log sets and manage exercises]
    G --> H[Optional cardio and workout notes]
    H --> I{Finish, cancel or leave?}
    I -->|Leave| J[Keep active workout for resume]
    J --> F
    I -->|Cancel| K[Mark cancelled]
    I -->|Finish| L{At least one completed set?}
    L -->|No| G
    L -->|Yes| M[Save completed workout]
    M --> N[View workout summary and history]
    N --> O[Advance to next split day]
    S --> R[Keep same next split day]
    K --> R
```

### 3. Exercise and set tracking

Each plan contains exercise slots. A slot defines the planned number of sets and an ordered list of exercise options. Starting a workout selects the first option and creates the initial set entries. During the session, the athlete can select a valid alternative, log actual performance, add extra sets or exercises, skip exercises and record notes.

Tracking modes include weight and repetitions, repetitions only, duration only, and weight with duration. This allows the same workout journal to represent resistance training and bodyweight or timed movements.

### 4. Cardio and progress

Cardio is optional and can be added, updated or removed before finishing a workout. Supported activity types include treadmill, walking, jogging, running, cycling, elliptical, jump rope and stair climber. Relevant fields include intensity, duration, speed, incline, resistance, distance and notes.

The progress workflow combines saved workout sessions with the personal profile and recorded measurements. The dashboard and analytics pages display available metrics without requiring every optional measurement to be entered.

## System Architecture

GymTracker uses a TypeScript monorepo with two independently managed npm packages. It follows a layered REST architecture rather than a microservice design.

```mermaid
flowchart TB
    U[Browser / Android PWA]
    subgraph FE[React frontend]
        A[Access gate and routing]
        B[Pages and UI components]
        C[Custom hooks]
        D[API services and Axios client]
        SW[Service worker / static shell cache]
        LS[Theme and tab-scoped draft storage]
        A --> B --> C --> D
        B <--> LS
    end
    subgraph BE[Express backend]
        E[Authentication and origin validation]
        R[REST routes]
        CO[Controllers]
        S[Business logic services]
        V[Validators and utilities]
        M[Mongoose models]
        E --> R --> CO --> S --> M
        S --> V
    end
    DB[(MongoDB)]
    U --> A
    U <--> SW
    D -->|JSON over /api| E
    M <--> DB
```

### Development architecture

```text
Browser -> Vite dev server (localhost:5173)
                 |
                 | /api through Vite proxy
                 v
           Express (localhost:3000) -> MongoDB
```

### Production architecture

```text
Browser / Android PWA
          |
        HTTPS
          |
   Single Express service
      |             |
      | /api        | / and frontend routes
      v             v
   REST API     React static build
      |
   MongoDB
```

In production, Express serves the compiled frontend, handles SPA navigation fallback, exposes the REST API at `/api` and provides a public process health endpoint at `/health`. Unknown API paths return API errors rather than frontend HTML.

### Architectural decisions

- **Single origin:** simplifies cookie authentication, API requests and deployment configuration.
- **Controller/service separation:** controllers handle the HTTP interface while services implement training and analytics rules.
- **Mongoose schemas:** enforce document constraints and support typed persistence.
- **React hooks:** manage local UI state, data fetching, timers and draft recovery without a separate global state library.
- **Lazy-loaded pages:** reduce the amount of JavaScript needed for the initial application entry point.
- **Single active workout:** a partial unique index and duplicate-key handling protect against concurrent workout creation; optimistic concurrency helps detect conflicting session updates.
- **Static-only PWA caching:** the service worker does not intentionally cache private API responses.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Styling | Tailwind CSS, CSS |
| Navigation | React Router DOM |
| HTTP client | Axios |
| Data visualization | Recharts |
| Icons | Lucide React |
| Backend runtime | Node.js 24 |
| API framework | Express.js |
| Database | MongoDB |
| ODM | Mongoose |
| Configuration | dotenv, environment variables |
| Authentication | Node.js crypto, HMAC-signed HTTP-only cookies |
| Backend testing | Vitest, Supertest, MongoMemoryServer, V8 coverage |
| Frontend testing | Node.js test runner, ESLint |
| Browser testing | Chromium via Chrome DevTools Protocol |
| Performance auditing | Lighthouse |
| PWA | Web App Manifest, Service Worker API, Cache Storage API |
| CI/CD | GitHub Actions, Render Blueprint |

See each package's `package.json` and `package-lock.json` for exact dependency versions.

## Folder Structure

The tree below shows the main source directories and entry points; generated builds, dependencies and individual files within large directories are omitted for readability.

```text
GymTracker/
├── .github/
│   └── workflows/
│       ├── backend-ci.yml
│       └── frontend-ci.yml
├── backend/
│   ├── e2e/
│   │   ├── chromium.mjs
│   │   └── workout.test.mjs
│   ├── src/
│   │   ├── config/
│   │   │   └── db.ts
│   │   ├── controllers/
│   │   │   ├── workoutSession/
│   │   │   │   ├── session.controller.ts
│   │   │   │   ├── exercise.controller.ts
│   │   │   │   ├── set.controller.ts
│   │   │   │   └── cardio.controller.ts
│   │   │   └── ...
│   │   ├── middleware/
│   │   │   ├── auth.middleware.ts
│   │   │   └── error.middleware.ts
│   │   ├── models/
│   │   │   ├── exercise.model.ts
│   │   │   ├── workoutPlan.model.ts
│   │   │   ├── workoutSession.model.ts
│   │   │   ├── profile.model.ts
│   │   │   └── bodyMeasurement.model.ts
│   │   ├── routes/
│   │   │   ├── exercise.routes.ts
│   │   │   ├── workoutPlan.routes.ts
│   │   │   ├── workoutSession.routes.ts
│   │   │   ├── workoutCalendar.routes.ts
│   │   │   ├── workoutHistory.routes.ts
│   │   │   ├── profile.routes.ts
│   │   │   ├── bodyMeasurement.routes.ts
│   │   │   ├── bodyAnalytics.routes.ts
│   │   │   └── dashboard.routes.ts
│   │   ├── seeds/
│   │   │   ├── exercise.seed.ts
│   │   │   ├── workoutPlan.seed.ts
│   │   │   └── index.ts
│   │   ├── services/
│   │   │   ├── workoutSession/
│   │   │   │   ├── session.service.ts
│   │   │   │   ├── session.helpers.ts
│   │   │   │   ├── exercise.service.ts
│   │   │   │   ├── set.service.ts
│   │   │   │   └── cardio.service.ts
│   │   │   └── ...
│   │   ├── tests/
│   │   │   ├── fixtures/
│   │   │   ├── integration/
│   │   │   ├── unit/
│   │   │   └── setup.ts
│   │   ├── types/
│   │   ├── utils/
│   │   ├── validators/
│   │   └── app.ts
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── server.ts
│   ├── tsconfig.json
│   ├── tsconfig.build.json
│   └── vitest.config.ts
├── frontend/
│   ├── public/
│   │   ├── favicon.svg
│   │   ├── icon-192.png
│   │   ├── icon-512.png
│   │   ├── icons.svg
│   │   └── manifest.webmanifest
│   ├── scripts/
│   │   ├── build-worker.mjs
│   │   └── worker.template.js
│   ├── src/
│   │   ├── api/
│   │   │   └── axios.ts
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── common/
│   │   │   ├── layout/
│   │   │   ├── measurements/
│   │   │   ├── profile/
│   │   │   ├── ui/
│   │   │   └── workout/
│   │   ├── hooks/
│   │   ├── pages/
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── WorkoutPage.tsx
│   │   │   ├── ExercisesPage.tsx
│   │   │   ├── ExerciseDetailsPage.tsx
│   │   │   ├── WorkoutPlansPage.tsx
│   │   │   ├── WorkoutHistoryPage.tsx
│   │   │   ├── WorkoutDetailsPage.tsx
│   │   │   ├── CalendarPage.tsx
│   │   │   ├── BodyMeasurementsPage.tsx
│   │   │   ├── ProgressPage.tsx
│   │   │   └── ProfilePage.tsx
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── tests/
│   │   ├── unit.test.mjs
│   │   └── audit.mjs
│   ├── .env.example
│   ├── eslint.config.js
│   ├── index.html
│   ├── package.json
│   ├── package-lock.json
│   ├── README.md
│   ├── tsconfig.json
│   ├── tsconfig.app.json
│   ├── tsconfig.node.json
│   └── vite.config.ts
├── .gitignore
├── DEPLOYMENT.md
├── DEVELOPMENT_PROGRESS.md
├── render.yaml
└── README.md
```

### Important entry points

| File or directory | Responsibility |
| --- | --- |
| `backend/server.ts` | Load configuration, connect to MongoDB, create required indexes and start the HTTP server |
| `backend/src/app.ts` | Express configuration, middleware, API routing and production frontend serving |
| `backend/src/middleware/auth.middleware.ts` | PIN authentication, session validation and request-origin checks |
| `backend/src/services/` | Training lifecycle, attendance, progress calculations and other business rules |
| `frontend/src/main.tsx` | React entry point and service worker registration |
| `frontend/src/App.tsx` | Client-side routes and lazy-loaded pages |
| `frontend/src/components/common/AccessGate.tsx` | Login screen and session-based access gate |
| `frontend/src/api/axios.ts` | Shared API client and authentication-related error handling |
| `frontend/src/hooks/` | Data fetching, UI behavior, theme, timer and workout draft logic |
| `frontend/scripts/` | Build-time generation of the service worker and cache version |
| `render.yaml` | Intended single-service Render deployment configuration |

## Pages and Navigation

| Route | Page | Purpose |
| --- | --- | --- |
| `/` | Dashboard | Today's status, current/next workout and summary metrics |
| `/workout` | Active workout | Exercise, set, rest timer, cardio and notes logging |
| `/exercises` | Exercise library | Browse and filter available exercises |
| `/exercises/:slug` | Exercise details | Exercise information, alternatives and performance history |
| `/plans` | Workout plans | View the four seeded training plans |
| `/history` | Workout history | Browse completed, skipped and cancelled sessions |
| `/history/:sessionId` | Workout details | Review a recorded session and its summary |
| `/calendar` | Attendance | View recent training and rest-day history |
| `/measurements` | Body measurements | Record and manage body measurements |
| `/progress` | Body progress | Analyze measurement trends and body composition |
| `/profile` | Personal profile | Manage fitness targets, settings and logout |

The application uses a desktop sidebar and mobile navigation with a More menu for additional destinations. The PIN screen is an application-level access gate, not a separate URL.

## Database Design

The application uses five primary Mongoose models. Workout sets and cardio segments are embedded in workout sessions, which keeps each training record together.

| Model | Main fields and purpose |
| --- | --- |
| `Exercise` | Name, unique exercise slug, primary/secondary muscles, equipment, exercise type, tracking type and alternative slugs |
| `WorkoutPlan` | Name, split, day, exercise slots, set counts, exercise options and optional cardio suggestions |
| `WorkoutSession` | Workout plan reference, split day, status, embedded exercises/sets, cardio segments, timestamps, notes and skip reason |
| `Profile` | Name, date of birth, optional gender, height, fitness goals, target measurements and training frequency |
| `BodyMeasurement` | Measurement date, weight, optional waist/neck/hip/chest/shoulders/arms/thighs/calves, body-fat percentage and notes |

```mermaid
erDiagram
    WORKOUT_PLAN ||--o{ WORKOUT_SESSION : referenced_by
    WORKOUT_PLAN ||--o{ PLAN_SLOT : embeds
    PLAN_SLOT ||--o{ EXERCISE_OPTION : embeds
    EXERCISE ||--o{ EXERCISE_OPTION : referenced_by_slug
    WORKOUT_SESSION ||--o{ SESSION_EXERCISE : embeds
    EXERCISE ||--o{ SESSION_EXERCISE : referenced_by_slug
    SESSION_EXERCISE ||--o{ WORKOUT_SET : embeds
    WORKOUT_SESSION ||--o{ CARDIO_SEGMENT : embeds
```

The diagram shows the logical training relationships, including embedded objects. Profile and body measurements are independent single-user records; there is no multi-user foreign-key relationship. No separate login/session collection is required for the signed-cookie implementation.

### Body analytics

| Metric | Calculation or input |
| --- | --- |
| BMI | Weight in kg divided by height in meters squared |
| Body-fat percentage | Manually recorded value, or circumference-based estimate when required measurements are available |
| Fat mass | Weight × body-fat percentage / 100 |
| Lean body mass | Weight minus estimated fat mass |
| Waist-to-height ratio | Waist and height expressed in the same unit before division |
| Target progress | Difference between current and target weight or waist |

The body analytics code uses kilograms for weight, centimeters for height, and inches for waist/neck/hip circumference inputs. Estimates are displayed only when the required inputs are available and valid. These calculations are informational fitness estimates, not medical diagnoses.

## REST API Reference

The frontend uses `/api` as its API base URL. All private resource endpoints require an authenticated session, except in explicitly enabled non-production test/development bypass mode. Successful login and logout set or clear a cookie rather than returning a bearer token.

### Health and authentication

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Public process health response |
| POST | `/api/auth/login` | Validate PIN and issue session cookie |
| GET | `/api/auth/session` | Verify the current session |
| POST | `/api/auth/logout` | Clear the session cookie |

### Dashboard, exercises and plans

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/dashboard` | Dashboard data |
| GET | `/api/exercises` | Exercise list with optional filters |
| GET | `/api/exercises/:slug` | Exercise details |
| GET | `/api/exercises/:slug/alternatives` | Exercise alternatives |
| GET | `/api/exercises/:slug/previous` | Previous exercise performance |
| GET | `/api/exercises/:slug/progress` | Exercise progress and personal records |
| GET | `/api/workout-plans` | All workout plans |
| GET | `/api/workout-plans/next` | Next workout plan |

### Workout lifecycle

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/workouts/active` | Retrieve active workout |
| POST | `/api/workouts/start` | Start or resume a workout |
| POST | `/api/workouts/skip` | Skip today's workout |
| PATCH | `/api/workouts/:sessionId/cancel` | Cancel an active workout |
| PATCH | `/api/workouts/:sessionId/finish` | Finish an active workout |

### Workout exercise management

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/workouts/:sessionId/exercises` | Add an extra exercise |
| PATCH | `/api/workouts/:sessionId/exercises/reorder` | Reorder exercises |
| PATCH | `/api/workouts/:sessionId/exercises/:exerciseIndex/replace` | Select an alternative exercise |
| PATCH | `/api/workouts/:sessionId/exercises/:exerciseIndex/skip` | Skip an exercise |
| PATCH | `/api/workouts/:sessionId/exercises/:exerciseIndex/unskip` | Restore a skipped exercise |
| DELETE | `/api/workouts/:sessionId/exercises/:exerciseIndex` | Remove an extra exercise |

### Set and cardio management

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/workouts/:sessionId/exercises/:exerciseIndex/sets` | Add an extra set |
| PATCH | `/api/workouts/:sessionId/exercises/:exerciseIndex/sets/:setNumber` | Update a set |
| DELETE | `/api/workouts/:sessionId/exercises/:exerciseIndex/sets/:setNumber` | Remove a set |
| POST | `/api/workouts/:sessionId/cardio` | Add cardio |
| PATCH | `/api/workouts/:sessionId/cardio/:cardioIndex` | Update cardio |
| DELETE | `/api/workouts/:sessionId/cardio/:cardioIndex` | Remove cardio |

### Calendar, history and profile

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/calendar/today` | Today's training status |
| GET | `/api/calendar` | Recent attendance calendar |
| GET | `/api/workout-history` | Paginated workout history |
| GET | `/api/workout-history/:sessionId` | Session details |
| GET | `/api/workout-history/:sessionId/summary` | Workout summary |
| GET | `/api/profile` | Retrieve personal profile |
| PUT | `/api/profile` | Create or update personal profile |

### Measurements and body analytics

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/body-measurements` | Record a measurement |
| GET | `/api/body-measurements` | Measurement history |
| GET | `/api/body-measurements/latest` | Latest measurement |
| GET | `/api/body-measurements/:measurementId` | Retrieve an individual record |
| PATCH | `/api/body-measurements/:measurementId` | Update a measurement |
| DELETE | `/api/body-measurements/:measurementId` | Delete a measurement |
| GET | `/api/body-analytics/composition` | Current body composition |
| GET | `/api/body-analytics/progress` | Historical body measurement progress |

### Response convention

Resource responses generally use a JSON envelope containing `success` and `data`. Authentication and health endpoints can return a simpler success response; errors include a message where available.

```json
{
  "success": true,
  "data": {}
}
```

An unauthenticated protected request returns HTTP `401`, for example:

```json
{
  "success": false,
  "message": "Authentication required"
}
```

Consult the controllers, validators and integration tests for the exact request/response schema of each route.

## Authentication and Security

The V1 access mechanism is designed for a single owner. It exchanges a four-digit PIN for a stateless HMAC-signed session cookie.

| Mechanism | Current behavior |
| --- | --- |
| PIN | Four digits, supplied privately through `GYM_ACCESS_TOKEN` |
| Signing key | Random 64-character hexadecimal `GYM_SESSION_SECRET` |
| Session | Signed expiration timestamp and random nonce; 30-day lifetime |
| Cookie | `gym_session`, `HttpOnly`, `SameSite=Strict`, `Path=/`; `Secure` in production |
| Origin checks | Login, logout and authenticated write requests validate the request origin |
| Login throttling | Global in-memory lockout after 20 unsuccessful attempts for two minutes |
| Logout | Clears the browser's session cookie |
| Secret or PIN rotation | Invalidates previously signed sessions after backend restart |
| API caching | API responses use `Cache-Control: no-store` |
| Production bypass | Authentication cannot be disabled in production |
| Browser hardening | Content Security Policy for the served frontend, content type sniffing protection and referrer policy |

### Security boundaries

**Do not treat a four-digit PIN as sufficient protection for an internet-exposed journal containing personal data.** There are only 10,000 possible PINs. The in-memory attempt counter resets on process restart and is not shared across instances; a global lockout also allows denial of service. Before using real records on a public host, strengthen authentication and rate limiting or restrict access through a genuinely private network/access layer.

The current stateless session has no server-side revocation list. Logout removes the cookie from that browser but does not invalidate a copied cookie before expiry. Rotating the PIN or signing secret invalidates all existing sessions. Keep the secret on the backend; never include secrets in a `VITE_*` variable, commit, screenshot or README.

HttpOnly protects the session cookie from ordinary JavaScript reads; it does not encrypt the browser's local draft storage. Avoid using an untrusted or shared device.

## Local Setup

**V1 only.** For the V2 branch, follow the [V2 development setup](docs/v2/02-DEVELOPMENT-SETUP.md).

### Prerequisites

- Node.js 24 and npm
- Git
- A running local MongoDB instance or an authorized MongoDB Atlas database
- A Chromium-based browser for E2E testing

### 1. Clone the repository

```bash
git clone https://github.com/vivekchanne06-web/GymTracker.git
cd GymTracker
```

### 2. Install dependencies

From the repository root:

```bash
npm ci --prefix frontend
npm ci --prefix backend
```

### 3. Configure the environment

For a fresh checkout, create the local environment files from their examples. Do not overwrite existing private configuration files.

**Windows PowerShell**

```powershell
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (!(Test-Path frontend/.env)) { Copy-Item frontend/.env.example frontend/.env }
```

**macOS/Linux**

```bash
[ -f backend/.env ] || cp backend/.env.example backend/.env
[ -f frontend/.env ] || cp frontend/.env.example frontend/.env
```

Set the backend MongoDB URI to a dedicated development database, choose your private PIN and generate a new signing secret:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Copy the generated secret into the backend `.env` file. Use the configuration described in [Environment Variables](#environment-variables).

### 4. Seed the initial exercise library and plans

For a **new, empty development database only**, run:

```bash
npm run seed --prefix backend
```

This upserts the exercise library and four workout plans. The seed script updates existing matching exercise/plan definitions, so do not run it casually against an existing journal. Deployments and automated tests do not require reseeding personal records.

### 5. Run the development servers

Open two terminals from the repository root.

**Terminal 1 — Backend**

```bash
npm run dev --prefix backend
```

**Terminal 2 — Frontend**

```bash
npm run dev --prefix frontend
```

Open `http://localhost:5173`, enter the configured PIN, and verify the dashboard. The backend normally listens on port `3000`. Keep the default Vite port for the existing origin checks, or update the development proxy and allowed origins deliberately if changing ports.

## Environment Variables

### Backend (`backend/.env`)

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

Fill in the empty PIN and secret values privately before starting with authentication enabled.

| Variable | Description |
| --- | --- |
| `PORT` | HTTP listening port; use the hosting platform's assigned port in production |
| `NODE_ENV` | `development`, `test` or `production` |
| `MONGO_URI` | Connection URI for the intended MongoDB database |
| `FRONTEND_ORIGINS` | Optional comma-separated allowed CORS origins for development; distinct from login/write origin validation |
| `SERVE_FRONTEND` | `true` to serve the compiled frontend from Express |
| `GYM_AUTH_DISABLED` | `true` only for explicitly isolated development/test use; must be `false` in production |
| `GYM_ACCESS_TOKEN` | Private four-digit PIN; legacy variable name retained for compatibility |
| `GYM_SESSION_SECRET` | Private 64-character hexadecimal signing key |

### Frontend (`frontend/.env`)

```dotenv
VITE_API_BASE_URL=/api
```

The relative URL supports the development proxy and same-origin production architecture. All Vite environment variables are public build-time values; never put credentials in them.

## Production Build

To reproduce the single-origin build locally, use the following PowerShell commands from the repository root:

```powershell
$env:NODE_ENV="production"
npm run build --prefix frontend
npm run build --prefix backend
```

Then start Express with production-mode frontend serving and authentication enabled:

```powershell
$env:NODE_ENV="production"
$env:SERVE_FRONTEND="true"
$env:GYM_AUTH_DISABLED="false"
npm start --prefix backend
```

Equivalent macOS/Linux commands:

```bash
NODE_ENV=production npm run build --prefix frontend
npm run build --prefix backend
NODE_ENV=production SERVE_FRONTEND=true GYM_AUTH_DISABLED=false npm start --prefix backend
```

Use a configured private development database when testing locally. Do not commit environment files or generated build folders.

| Local URL | Expected behavior |
| --- | --- |
| `http://localhost:3000/` | Compiled React application |
| `http://localhost:3000/health` | Public process health response |
| `http://localhost:3000/calendar` | SPA page, including direct navigation and refresh |
| `http://localhost:3000/api/profile` | HTTP 401 without a valid session |

The frontend output is `frontend/dist/`, and the backend output is `backend/dist/`. Express resolves the frontend build relative to the backend working directory, which is why the npm prefix command is used. Production startup requires the compiled frontend to exist when `SERVE_FRONTEND=true`.

## Progressive Web App

GymTracker includes a web app manifest, app icons and a generated service worker. Installation is available on supported browsers when installability requirements are met.

### Install on Android

After deploying a verified HTTPS release:

1. Open the application's HTTPS URL in Chrome on Android.
2. Use the in-app **Install GymTracker** option when available, or the browser menu's **Install app** / **Add to Home screen** option.
3. Launch GymTracker from the home screen.
4. Unlock with the configured PIN and verify that the session persists after reopening while online.

### Offline behavior

| Capability | Offline behavior |
| --- | --- |
| Cached application shell | Available after a successful online cache installation |
| Theme preference | Restored from local browser storage |
| Reopening | Last verified account for up to 24 hours, bounded by server session expiry |
| Exercises, plans, history and saved recommendations | Previously cached data |
| Scheduled and freestyle workout logging | IndexedDB device saves and ordered foreground synchronization |
| Drafts, pause and rest timers | Recovered from the account journal |
| New AI requests, account and program edits, measurements | Online only |

Review the [offline setup, recovery and conflict guide](docs/v2/14-OFFLINE-SYNCHRONIZATION.md) before using a shared device. Clearing site data can destroy pending workouts.

### Application updates

Each frontend build generates a versioned service worker and static cache from the compiled asset contents. A new worker waits until the previous release no longer has active clients, helping keep the HTML and lazy-loaded JavaScript chunks consistent. Close old app windows and reopen when an update is ready.

## Testing and Quality Assurance

Automated backend and E2E tests use disposable MongoDB databases and test credentials, not personal workout records. The browser suite creates its own temporary browser profile and isolated same-origin server. Do not run test commands with a personal database intentionally substituted for the test database.

### Backend testing

PowerShell, from the repository root:

```powershell
$env:NODE_ENV="test"
$env:GYM_AUTH_DISABLED="true"
$env:SERVE_FRONTEND="false"
npm run test:coverage --prefix backend
```

Other available scripts:

```bash
npm run test:unit --prefix backend
npm run test:integration --prefix backend
npm run test:watch --prefix backend
```

The auth integration tests explicitly enable authentication in their isolated configuration. Tests cover the API, exercise and workout management, concurrency, calendar, history, analytics, profile and validation.

Configured coverage gates:

| Metric | Minimum required |
| --- | ---: |
| Statements | 90% |
| Branches | 80% |
| Functions | 95% |
| Lines | 90% |

These percentages are thresholds, not claims about the most recent measured coverage. The generated reports are written to `backend/coverage/`.

### Frontend checks

```powershell
$env:NODE_ENV="production"
npm run lint --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
npm run build --prefix backend
```

The frontend unit suite covers timer persistence, measurement formatting, Indian calendar dates, request errors, manifest icons, draft restoration and extra-exercise selection.

### Chromium end-to-end tests

Use a production-mode frontend build for PWA registration, then run the backend harness in test mode:

```powershell
$env:NODE_ENV="production"
npm run build:e2e --prefix frontend
$env:NODE_ENV="test"
npm run test:e2e --prefix backend
```

The build is isolated under `frontend/dist-e2e/`. The E2E scenario exercises:

- Invalid and valid PIN login, persistent session on reload, HttpOnly cookie checks, logout and reauthentication.
- Profile and measurement entry, next-workout flow, exercise replacement, set completion, draft restoration, timer persistence and workout history.
- Responsive layouts across mobile and desktop viewport widths.
- PWA installability, versioned service-worker updates, offline shell launch and saved theme restoration.

The first execution may need to download a MongoDB binary. Set `CHROME_BIN` if Chromium is installed in a non-default location. Optionally set `GYM_SCREEN_DIR` to an absolute folder outside the production build to capture fixture screenshots.

### Lighthouse audit

Lighthouse is installed separately from the application dependencies. The audit uses a local fixture dashboard and simulated session endpoint rather than your real records.

```powershell
$env:NODE_ENV="production"
npm run build:e2e --prefix frontend
npm install --prefix "$env:TEMP\gymtracker-audit" --no-save lighthouse@12.8.2
Push-Location frontend
node tests/audit.mjs "$env:TEMP\gymtracker-audit\node_modules\lighthouse\cli\index.js"
Pop-Location
```

The JSON report is generated at `frontend/dist-e2e/audit/lighthouse.json`. Set `CHROME_PATH` if Lighthouse cannot find your browser. Local fixture scores do not measure production network latency or Render cold starts.

### Verification status

| Check | Latest known local result |
| --- | --- |
| Frontend lint | Passed |
| Frontend unit tests | 7 passed, 0 failed |
| Frontend production build | Passed |
| Backend TypeScript build | Passed |
| Chromium E2E, including logout | 1 complete scenario passed, 0 failed |
| Backend coverage | Completion reported; latest percentages not included here |
| Lighthouse | Completion reported; latest scores not included here |
| Hosted release / Android device | Not yet verified |

## CI/CD and Deployment

**V1 only.** The PIN-based Render instructions below describe the V1 release configuration.

The repository includes GitHub Actions workflows for backend and frontend verification.

| Workflow | Responsibilities |
| --- | --- |
| `backend-ci.yml` | Install backend dependencies, compile TypeScript, run backend tests and enforce coverage gates, upload reports |
| `frontend-ci.yml` | Install frontend dependencies, lint, run frontend unit tests, build production/E2E frontend, execute Chromium tests, run Lighthouse and upload artifacts |

The intended Render deployment uses one Node web service for both the API and the frontend. The `render.yaml` Blueprint defines build and startup commands, a health check at `/health` and environment configuration. Subsequent deploys are intended to follow successful CI checks.

### Intended Render configuration

| Setting | Value |
| --- | --- |
| Service type | Node web service |
| Node version | 24 |
| Build command | `npm ci --prefix frontend --include=dev && npm run build --prefix frontend && npm ci --prefix backend --include=dev && npm run build --prefix backend` |
| Start command | `npm start --prefix backend` |
| Health check | `/health` |
| `NODE_ENV` | `production` |
| `SERVE_FRONTEND` | `true` |
| `GYM_AUTH_DISABLED` | `false` |
| `VITE_API_BASE_URL` | `/api` |
| Required private variables | `MONGO_URI`, `GYM_ACCESS_TOKEN`, `GYM_SESSION_SECRET` |

Before publishing personal data, address the authentication limitation described above. Store private variables in the hosting environment, use a dedicated least-privilege database account, restrict database network access appropriately and confirm that the intended database is selected. Deployment does not automatically seed the database.

### Release verification

- Verify CI results for the exact release commit.
- Confirm HTTPS, `/health`, frontend routing and unauthenticated API rejection.
- Test login, cookie settings, refresh, logout and reauthentication.
- Check that private API responses are not cached by the service worker.
- Verify PWA installation and reopening on a physical Android device.
- Avoid destructive smoke tests against personal data; use an isolated test database for write testing.
- Keep a database backup and a known-good release configuration for rollback.

See [DEPLOYMENT.md](DEPLOYMENT.md) for detailed release instructions and [DEVELOPMENT_PROGRESS.md](DEVELOPMENT_PROGRESS.md) for the project development log. Keep those documents aligned with the current single-origin architecture and cookie authentication before publishing.

## Troubleshooting

| Issue | What to check |
| --- | --- |
| MongoDB connection error | URI, database credentials, network allowlist, local service status and DNS configuration |
| Development API requests fail | Backend running on port 3000, `VITE_API_BASE_URL=/api` and Vite proxy configuration |
| Login returns HTTP 403 | Open the supported frontend origin; verify request origin, host, JSON content type and HTTPS in hosted production |
| Login returns HTTP 401 | PIN is incorrect, cookie is missing/expired, or signing configuration changed |
| Login returns HTTP 429 | In-memory login attempt lockout is active |
| Frontend build not found | Build the frontend and start from the backend package working directory using `npm start --prefix backend` |
| Service worker not registered | Verify production-mode frontend build, generated `sw.js`, secure context and browser support |
| E2E test timeout on first run | MongoMemoryServer may need to download its binary; rerun after the successful download |
| Chromium executable not found | Set `CHROME_BIN` to the installed executable for the browser suite |
| Lighthouse browser not found | Set `CHROME_PATH` to a compatible local Chromium executable |
| Old PWA release still visible | Close old app windows and reopen after the updated worker has activated |
| Unexpected behavior after tests | Clear or reset temporary shell environment overrides (`NODE_ENV`, `GYM_AUTH_DISABLED`, `SERVE_FRONTEND`) before returning to development |

## Limitations and Future Improvements

### Current limitations

- Designed for one owner; no multi-user registration, user roles or per-user data isolation.
- Four-digit PIN authentication and in-memory throttling are not suitable as the only protection for public personal data.
- Stateless logout cannot revoke a previously copied cookie.
- Workout synchronization needs a foreground app and a verified account. Device storage can be evicted.
- Draft persistence depends on the current browser tab and matching workout revision.
- Seeded workout plans are predefined; the current API does not expose general workout-plan authoring.
- Body composition estimates depend on the quality and completeness of entered measurements.
- Hosted performance, release configuration and physical Android device behavior still require verification.

### Possible future improvements

- Stronger authentication, durable rate limiting and server-side session revocation.
- Backup and export of training records.
- Configurable workout templates and rest-day schedules.
- More detailed strength and body composition trend analysis.
- Verify installed offline workouts on physical devices.

These are potential improvements, not implemented features or committed release dates.

## Author

**Vivek Channe**

- GitHub: [vivekchanne06-web](https://github.com/vivekchanne06-web)
- LinkedIn: [Vivek Channe](https://www.linkedin.com/in/vivek-channe/)

Built as a personal fitness journal and a practical full-stack engineering project, with an emphasis on maintainable business logic, responsive user experience, reliable training records and automated testing.

## Phase 12 AI evaluations
See [evaluation gates and results](docs/v2/12-AI-EVALS.md). Run npm run eval:regression from backend. Live probes are opt-in.

### V2 security review

See the [Phase 16 threat model and release gates](docs/v2/16-PRODUCTION-SECURITY-PRIVACY.md), [reporting guidance](SECURITY.md) and [draft notices](frontend/public/privacy.html). The blueprint is for review only. Google Health remains disabled.
