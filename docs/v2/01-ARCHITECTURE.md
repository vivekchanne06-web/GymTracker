# GymTracker V2 — System Architecture

The [Phase 13 client](13-FRONTEND.md) uses route-level React modules and credentialed Axios calls to the existing monolith. Server snapshots, scheduling, AI validation and access control remain authoritative. Components own temporary form and display state.

**V2 development architecture through Phase 06.** One Express backend authenticates Google users, stores revocable per-device sessions in MongoDB, and scopes private fitness records to the authenticated account. The backend also provides shared/private exercise lookup, user-owned workout programs, static shared templates, flexible scheduling, session logging and historical snapshots.

The diagrams and module layout below also describe the longer-term design. AI, health integrations, workers, distributed caches and offline synchronization remain planned or conditional. V2 frontend integration and public-release reviews remain open. [Implemented routes](06-API-CONTRACTS.md) · [Release gates](05-SECURITY-REQUIREMENTS.md#public-release-requirements)

## 1. Objective

Transform GymTracker into a secure, scalable, multi-user, AI-powered fitness platform while preserving the existing V1 application and historical data.

## 2. Architecture Approach

GymTracker V2 will follow a modular monolith architecture.

The application will maintain a single deployable backend with independent business modules and clearly defined responsibilities.

Microservices, distributed systems and additional infrastructure will be introduced only when justified by actual scalability or functional requirements.

## 3. Technology Stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React, TypeScript, Vite | Existing |
| Styling | Tailwind CSS | Existing |
| Backend | Node.js, Express.js, TypeScript | Existing |
| Primary database | MongoDB, Mongoose | Existing |
| Authentication | Google OpenID Connect and opaque cookie sessions | Implemented in development |
| Session storage | MongoDB | Implemented |
| API | Express REST API under `/api/v1` | Implemented |
| Caching | Redis | Deferred |
| Background jobs | BullMQ | Deferred |
| Vector search | MongoDB Atlas Vector Search | Planned for RAG |
| Offline storage | IndexedDB | Planned |
| Object storage | S3-compatible storage | Deferred |
| AI integration | LLM API | Planned |
| AI tool integration | MCP | Conditional |
| AI evaluation | Evals | Planned |
| Testing | Unit, integration, E2E | Existing |
| CI/CD | GitHub Actions | Existing |
| Deployment | Render | Historical V1 configuration |
| Monitoring | Structured logs and metrics | Planned |

## 4. High-Level System Design

```text
React PWA
    |
    | HTTPS
    |
Express REST API
    |
    +-- Authentication and Authorization
    +-- Request Validation
    +-- Rate Limiting
    +-- Error Handling
    |
Modular Monolith
    |
    +-- Users and Profiles
    +-- Exercise Library
    +-- Workout Templates
    +-- Workout Plans
    +-- Workout Sessions
    +-- Attendance
    +-- Body Measurements
    +-- Progress Analytics
    +-- Health Integration
    +-- AI Orchestration
    +-- Feedback and Administration
    |
MongoDB Atlas
```

Future infrastructure:

```text
Express API
    |
    +-- Redis
    |     +-- Distributed Rate Limiting
    |     +-- Caching
    |
    +-- BullMQ
    |     +-- Background Workers
    |
    +-- External LLM Providers
    |
    +-- MongoDB Atlas Vector Search
    |
    +-- Health Provider APIs
    |
    +-- S3-Compatible Object Storage
```

## 5. Backend Architecture

The backend will gradually transition from layer-based organization to feature-based modules.

```text
backend/src/
├── app.ts
├── config/
├── modules/
│   ├── auth/
│   ├── users/
│   ├── profiles/
│   ├── exercises/
│   ├── workoutTemplates/
│   ├── workoutPlans/
│   ├── workoutSessions/
│   ├── attendance/
│   ├── measurements/
│   ├── analytics/
│   ├── health/
│   ├── ai/
│   ├── notifications/
│   ├── feedback/
│   └── administration/
├── shared/
│   ├── middleware/
│   ├── validators/
│   ├── errors/
│   ├── types/
│   └── utils/
├── infrastructure/
├── migrations/
├── seeds/
└── tests/
```

Each module may contain its own routes, controllers, services, models, validators and types.

Existing modules will be reorganized incrementally rather than through a complete backend rewrite.

## 6. Frontend Architecture

```text
frontend/src/
├── app/
├── features/
│   ├── auth/
│   ├── onboarding/
│   ├── dashboard/
│   ├── exercises/
│   ├── workoutPlans/
│   ├── workouts/
│   ├── calendar/
│   ├── measurements/
│   ├── progress/
│   ├── health/
│   └── ai/
├── api/
├── components/
├── hooks/
├── types/
└── utils/
```

Existing components, hooks and services will be reused wherever practical.

Private frontend state must be cleared when the authenticated account changes.

## 7. Request Lifecycle

```text
Client Request
    |
Security Middleware
    |
Authentication
    |
Request Validation
    |
Controller
    |
Resource Authorization
    |
Business Service
    |
Mongoose
    |
MongoDB
    |
Response
```

Controllers handle HTTP requests and responses.

Services enforce business rules and resource ownership.

Database operations must use validated input and authenticated user context.

## 8. API Architecture

The multi-user API will use versioned REST endpoints under:

```text
/api/v1
```

API requirements:

- Consistent request and response contracts.
- Centralized error handling.
- Request validation.
- Pagination for growing collections.
- Appropriate HTTP status codes.
- Resource-level authorization.
- Rate limiting.
- Idempotency for retryable mutations.
- Backward compatibility where practical.

Detailed endpoint definitions will be maintained in the API contracts document.

## 9. Multi-User Architecture

GymTracker will use shared database collections with document-level ownership.

Profiles, workout days, workout sessions and measurements carry an immutable `userId`. Embedded preferences, exercises, sets and cardio inherit the parent owner.

Shared resources:

- Platform exercise library.
- Published workout templates.
- Reviewed fitness knowledge.

Private resources:

- User profiles and preferences.
- Custom exercises.
- Personal workout plans.
- Workout sessions.
- Body measurements.
- Health records.
- AI conversations and recommendations.

Ownership must be enforced across reads, writes, aggregations, background jobs, cache access and AI context retrieval.

Client-provided user identity must never be trusted.

## 10. Authentication and Authorization

The backend implements Google-only login and automatic registration. The callback consumes a browser-bound state transaction, exchanges the code with S256 PKCE, verifies the ID token and nonce, and identifies the account by Google's immutable subject. Only a verified email is accepted. Google tokens are discarded after verification.

An opaque session cookie identifies one device. The server checks its hash, expiry, revocation and account status before constructing the request identity. A user can list active sessions and revoke one, the other devices, or every device. Private routes derive ownership from this identity.

## 11. Background Processing

BullMQ and Redis may be introduced for:

- AI recommendation generation.
- Health data synchronization.
- Notifications and reminders.
- Data exports.
- Account deletion.
- Fitness knowledge embedding generation.

Background jobs must support retries, idempotency, failure handling and authenticated resource ownership.

Simple operations will remain synchronous.

## 12. AI Orchestration

```text
AI Request
    |
Authenticated User Context
    |
AI Orchestrator
    |
    +-- User Context Builder
    +-- Fitness Knowledge Retrieval
    +-- Prompt Management
    +-- LLM Provider Adapter
    +-- Structured Output Validation
    +-- Safety Validation
    +-- Usage Tracking
    |
Validated Recommendation
    |
User Confirmation
```

AI providers must not receive unrestricted database access.

AI-generated modifications require authorization and explicit user confirmation.

MongoDB Atlas Vector Search will be evaluated during the RAG implementation phase.

MCP will be introduced only when tool interoperability provides meaningful value.

## 13. Health Integration

Health integrations will use provider-specific adapters with a common normalization interface.

Requirements:

- Explicit user consent.
- Secure provider authorization.
- Standardized measurement units.
- Duplicate prevention.
- User-specific ownership.
- Restricted access to sensitive health information.

Native health platform integration requires technical feasibility verification because GymTracker is currently a PWA.

## 14. Offline Synchronization

The existing service worker will continue caching the static application shell.

IndexedDB will be introduced for structured offline workout storage.

```text
Offline Workout
    |
IndexedDB
    |
Pending Mutation Queue
    |
Network Reconnection
    |
Authentication and Ownership Validation
    |
Idempotency and Revision Check
    |
MongoDB
```

MongoDB remains the authoritative data source.

Offline records must be isolated by account.

Logout and account switching must prevent another account from accessing private local records.

Private API responses must not be cached by the service worker.

## 15. Horizontal Scaling

Initial deployment:

```text
React + Express
       |
MongoDB Atlas
```

Future deployment:

```text
Load Balancer
    |
    +-- API Instance 1
    +-- API Instance 2
    +-- API Instance 3
    |
MongoDB Atlas
```

Scaling requirements:

- Stateless API instances.
- Centrally stored authentication sessions.
- Shared rate limiting before multi-instance deployment.
- Database connection pooling.
- Efficient compound indexes.
- External storage for persistent files.
- Independently scalable background workers when required.

Infrastructure scaling will be based on measured latency, CPU usage, memory usage, database performance and workload.

## 16. Architecture Decisions and Alternatives

| Decision | Selected approach | Alternative |
|---|---|---|
| Application architecture | Modular monolith | Microservices |
| Primary database | MongoDB | PostgreSQL |
| Data isolation | Document-level ownership | Database per user |
| Session storage | MongoDB initially | Redis |
| Exercise logs | Embedded documents | Separate collection |
| User preferences | Embedded within profiles | Separate collection |
| Communication | REST | GraphQL |
| AI retrieval | Atlas Vector Search | Dedicated vector database |
| Offline storage | IndexedDB | localStorage |
| Deployment | Single-origin Render | Separate frontend and backend hosting |

Selected approaches prioritize maintainability, security, reuse and minimal infrastructure complexity.

## 17. Environment Isolation

| Environment | Branch | Database |
|---|---|---|
| V1 Production | main | GymTracker |
| V2 Integration | develop/v2 | gymtracker_v2_dev |
| V2 Feature Development | feature/* | gymtracker_v2_dev |
| Automated Testing | Any | Temporary isolated database |
| V2 Staging | Planned | Separate staging database |
| V2 Production | Planned | Separate production database |

Development and testing environments must never connect to the V1 production database.

## 18. Architectural Principles

- Separation of concerns.
- Explicit module boundaries.
- Privacy by design.
- Least-privilege access.
- Secure resource ownership.
- Reusable business logic.
- Type-safe API contracts.
- Controlled database migrations.
- Automated regression testing.
- Observability.
- Performance-driven infrastructure decisions.
- Incremental implementation.

## 19. Development Rules

- Preserve the existing V1 application and data.
- Develop features on dedicated branches.
- Integrate reviewed changes into develop/v2.
- Never commit credentials.
- Never execute unauthorized production migrations.
- Avoid unnecessary dependencies and infrastructure.
- Maintain documentation alongside implementation.
- Require passing tests and approval before production deployment.

## 20. Deferred Decisions

The following decisions will be finalized during their respective implementation phases:

- Redis deployment configuration.
- BullMQ worker configuration.
- LLM provider and model selection.
- Embedding model selection.
- MCP server responsibilities.
- AI evaluation framework.
- Health provider selection.
- Object storage provider.
- Monitoring platform.
- Production capacity requirements.
- Detailed data retention policies.

## 21. Implementation status

Phase 01 recorded the architecture proposal. Phase 02 implemented authentication, ownership, profile, onboarding and account management. Phase 03 expanded the exercise catalog and added private exercise ownership. Phase 04 implements workout programs, templates, flexible scheduling and session snapshots in the same modular monolith.

| Phase 04 module | Responsibility |
|---|---|
| `workoutProgram.service.ts` and validator | Owned program lifecycle, validation, template copying and optimistic concurrency |
| `workoutSchedule.service.ts` | Resolve the current or next scheduled day from the active program, local date, rest days and workout history |
| `workoutTemplates.ts` | Eleven code-defined templates; copying creates independent personal programs |
| `workoutSession/` and calendar/history services | Planned/freestyle session logging, snapshot preservation, attendance and history |
| `workoutPrograms.ts` migration | Development-only conversion and startup readiness checks |

The active program pointer is stored on the profile. Program days are embedded in the existing workoutplans collection. New planned sessions retain their plan version, day identifier and snapshot; existing historical records are not rewritten. Legacy read endpoints remain compatible, but legacy write endpoints are retired on V2.

No additional runtime, database, queue, microservice, caching layer or AI service was introduced. Implementation CI and development migration passed; documentation review, merge and frontend integration remain pending. [Phase 04 verification](../../DEVELOPMENT_PROGRESS.md#phase-04--workout-plans-and-flexible-splits)

## Phase 05 — Workout Tracking Engine

The workout session remains the unit of persistence. One owner-scoped MongoDB document holds performed exercises, sets, cardio, the program snapshot, workout feedback and recent corrections. Express controllers validate inputs and derive the owner from the authenticated session. Session mutations reuse the Mongoose revision. Starts and set creation support durable request keys for safe retries.

Attendance and rotation are derived from sessions. A paused workout retains the active slot. Scheduled occurrences use a separate unique date constraint, so freestyle and unscheduled training can coexist with the planned workout on one date. Completed scheduled workouts advance rotation. Partial workouts consume the occurrence and record attendance, with the same rotation day due next. Timezone and the start date stay with the session.

Rest countdowns run in the client. The active-workout response returns the latest completed set's known planned interval and an absolute deadline. A second signed-in device can recover that same deadline. No separate timer storage or process is required.

The existing history and previous-performance APIs expose the data needed for later strength calibration. Use completed working sets with known tracking and load metadata, per-side performance, the recorded exercise order and rest, and the session's pause time and feedback. Distinguish a program's original exercise from substitutions via the snapshot and replacement links. Existing athletes can continue logging normal training alongside their profile's prior strength information. New athletes can log a starter program using the same contract. A future calibration phase should assess coverage and quality by exercise. [Tracking API](06-API-CONTRACTS.md#phase-05--workout-tracking) · [Database design](03-DATABASE-DESIGN.md#phase-05--workout-session-storage).

## Phase 06 — Analytics read services

The modular Express backend now shares [calculation primitives](../../backend/src/utils/analytics.ts) and [owner-scoped application services](../../backend/src/services/analytics). Controllers supply the authenticated principal. The query layer validates windows and cursor bounds. History returns specific sets with source records. Reports stream projected sessions through reducers for performance, workload, cardio, attendance and muscle distribution. Dashboard calls reuse the loaded schedule. Archived catalog metadata is resolved in batches. Derived values have no separate cache or write path.

Current workout context uses the session snapshot, active exercise reference supplied by the caller, performed sets and rest state. Historical queries remain available independently. Future tools must pass through these same ownership and consent boundaries. See [calculation and replay rules](08-ANALYTICS.md).

## Phase 07 — Optional AI workout recommendations

Keep one Express/MongoDB monolith. Consent and safety check-in precede the owner-scoped context builder; existing scheduler, profile, analytics and exercise-history services provide recent working sets and bounded lifetime summaries. A durable atomic occurrence claim prevents duplicate external requests; Groq SDK targets only `openai/gpt-oss-120b` on the intended free plan. Application schema and independent semantic validation reject unsupported output before publication. History revisions and decisions are separate from actual workout metrics; scheduled workout sessions optionally keep a version/decision-prefix reference. Up to three recent linked performed sessions (four relevant rows each) inform future recommendations without promoting prior suggestions to measured capacity. Manual plans and logging never invoke the AI. No queue, Redis, vector database, frontend or new runtime.


## Phase 08 — Performance & infrastructure optimization

Retain a single Express/MongoDB modular monolith. Workload/volume/workouts endpoints aggregate only their existing workload and attendance result, rather than computing unused cardio, muscle distribution, plan coverage and PR sections. Full dashboard/other analytics retain the detailed report. A normalization memo belongs to a single immutable streamed session, shared across workload buckets and discarded after that session; it is not a persistent cache.

The AI builder reuses its server-read, owner-validated profile snapshot for recent/lifetime reads; lifetime summaries avoid unused chart-history rows and use a fixed 64-document cursor batch (the general report remains 32). Recent historical feedback uses the same owner-scoped projection and ordering without a count. No change to consent, model, request budget, provider-visible categories, history/evidence bounds or semantic gates. Rebuild/revalidate after inference and before acceptance; do not save an unverified recommendation. Claims, revisions and outcome links continue to use native MongoDB atomic constraints.

Authentication still checks active session and account status every request; do not cache revocation-sensitive identity. Rate limits remain process-local (including generation reuse and invalid attempts). MongoDB stores durable occurrence claims; application restarts reset limiter counters, not durable recommendation history. A failed database connection prevents authenticated reads/writes; AI provider failure alone does not prevent manual tracking. New infrastructure, connection-pool tuning and distributed coordination require measured need. No queue or Redis introduced.
