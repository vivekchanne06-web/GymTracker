# GymTracker V2 — System Architecture

## 1. Objective

Transform the existing personal workout tracker into a secure, scalable, multi-user fitness platform with AI-powered workout recommendations and personalized progress tracking.

## 2. Architecture Approach

Start with a modular monolith. Introduce additional infrastructure only when justified by functional requirements, performance measurements or scalability needs.

## 3. Technology Stack

| Layer | Technology | Status |
|---|---|---|
| Frontend | React, TypeScript, Vite | Existing |
| Styling | Tailwind CSS | Existing |
| Backend | Node.js, Express.js, TypeScript | Existing |
| Primary database | MongoDB, Mongoose | Existing |
| Caching | Redis | Proposed |
| Background jobs | BullMQ | Proposed |
| AI integration | LLM API | Planned |
| AI tool integration | MCP | Proposed |
| AI evaluation | Evals | Planned |
| Testing | Unit, integration, E2E | Existing |
| CI/CD | GitHub Actions | Existing |
| Deployment | Render | Existing |
| Monitoring | Structured logs and metrics | Planned |

## 4. Proposed System Design

```text
React PWA
    |
Express REST API
    |
    +-- Authentication & Authorization
    +-- User Management
    +-- Exercise Management
    +-- Workout Management
    +-- Progress Analytics
    +-- AI Recommendation Engine
    +-- Notification Management
    |
    +-- MongoDB
    +-- Redis (when required)
    +-- Background Workers (when required)
    +-- External AI Services
```

## 5. Backend Modules

- Authentication
- Users
- Profiles
- Exercises
- Workout plans
- Workout sessions
- Attendance
- Body measurements
- Analytics
- AI recommendations
- Notifications
- Administration

## 6. Architectural Principles

- Separation of concerns
- Modular and reusable components
- Type-safe APIs
- User-level data isolation
- Centralized validation and error handling
- Secure authentication and authorization
- Backward-compatible database migrations
- Automated testing
- Performance-driven infrastructure decisions
- Privacy by design

## 7. Environment Isolation

| Environment | Branch | Database |
|---|---|---|
| V1 Production | main | GymTracker |
| V2 Development | develop/v2 | gymtracker_v2_dev |
| Automated Testing | Any | Temporary isolated database |
| V2 Staging | Planned | Separate staging database |

## 8. Development Rules

- Preserve the working V1 application.
- Develop each feature independently.
- Maintain documentation alongside implementation.
- Never expose credentials.
- Never connect development services to production data.
- Test every feature before integration.
- Require review before production deployment.

## 9. Pending Architecture Decisions

- Authentication strategy
- Redis caching requirements
- Background job requirements
- AI model and provider selection
- MCP server responsibilities
- AI evaluation framework
- Monitoring and observability tools
- Production scaling strategy

These decisions will be finalized during their respective development phases.