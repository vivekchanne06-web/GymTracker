# GymTracker V2 — System Architecture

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
| Authentication | Server-side cookie sessions | Planned |
| Session storage | MongoDB | Planned |
| API | Versioned REST API | Planned |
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
| Deployment | Render | Existing |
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

Every private resource must contain an authenticated `userId`.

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

The initial authentication design will use:

- Email and password authentication.
- Argon2id password hashing.
- Opaque session tokens.
- Hashed session tokens stored in MongoDB.
- HttpOnly and Secure cookies.
- Appropriate SameSite and CSRF protections.
- Session expiration and revocation.
- Login rate limiting.
- Resource-level authorization.
- Role-based access where necessary.

MongoDB-backed sessions reduce initial infrastructure requirements.

Redis-backed sessions may be evaluated when performance or operational requirements justify them.

Authentication and data isolation must both be completed before public registration is enabled.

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

## 21. Implementation Status

System architecture is proposed for GymTracker V2.

Authentication, database migration, AI integration, background processing and additional infrastructure are not implemented as part of this architecture documentation phase.