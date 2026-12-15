# GymTracker V2 — API Contracts

## 1. API Architecture

GymTracker V2 will use a versioned REST API.

- Base path: `/api/v1`
- Data format: JSON
- Authentication: Server-side cookie sessions
- Transport: HTTPS in production
- Database identifiers: MongoDB ObjectId
- Timestamps: ISO 8601 UTC

Existing V1 endpoints will remain unchanged in production.

## 2. Authentication Endpoints

| Method | Endpoint | Access |
|---|---|---|
| POST | /auth/register | Public |
| POST | /auth/login | Public |
| POST | /auth/logout | Authenticated |
| GET | /auth/session | Authenticated |
| POST | /auth/verify-email | Verification token |
| POST | /auth/resend-verification | Restricted |
| POST | /auth/forgot-password | Public |
| POST | /auth/reset-password | Reset token |
| POST | /auth/change-password | Authenticated |
| GET | /auth/sessions | Authenticated |
| DELETE | /auth/sessions/:id | Session owner |

Authentication endpoints must enforce rate limits, secure session management and appropriate CSRF protection.

## 3. User and Profile Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /users/me | Current account |
| PATCH | /users/me | Update account |
| GET | /profile | Fitness profile |
| PUT | /profile | Create or update profile |
| GET | /preferences | User preferences |
| PATCH | /preferences | Update preferences |

Preferences are stored within the profile document but may have independent API endpoints.

## 4. Exercise Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /exercises | Shared exercise library |
| GET | /exercises/:id | Exercise details |
| GET | /exercises/:id/alternatives | Exercise alternatives |
| GET | /exercises/:id/progress | Personal exercise progress |
| GET | /custom-exercises | Personal exercises |
| POST | /custom-exercises | Create custom exercise |
| PATCH | /custom-exercises/:id | Update custom exercise |
| DELETE | /custom-exercises/:id | Archive custom exercise |

Shared exercise data is read-only for ordinary users.

Custom exercise access requires ownership validation.

## 5. Workout Template Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /workout-templates | Published templates |
| GET | /workout-templates/:id | Template details |
| POST | /workout-templates/:id/copy | Create personal plan |

Copying a template must not modify the original template.

## 6. Workout Plan Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /workout-plans | Personal plans |
| POST | /workout-plans | Create plan |
| GET | /workout-plans/active | Active plan |
| GET | /workout-plans/next | Next scheduled workout |
| GET | /workout-plans/:id | Plan details |
| PATCH | /workout-plans/:id | Update plan |
| PATCH | /workout-plans/:id/activate | Activate plan |
| DELETE | /workout-plans/:id | Archive plan |

Workout plans must support flexible training cycles.

## 7. Workout Session Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /workouts/active | Active session |
| POST | /workouts/start | Start or resume workout |
| POST | /workouts/skip | Skip scheduled workout |
| GET | /workouts/:id | Session details |
| PATCH | /workouts/:id/finish | Complete workout |
| PATCH | /workouts/:id/cancel | Cancel workout |
| POST | /workouts/:id/exercises | Add exercise |
| PATCH | /workouts/:id/exercises/reorder | Reorder exercises |
| PATCH | /workouts/:id/exercises/:logId/replace | Replace exercise |
| PATCH | /workouts/:id/exercises/:logId/skip | Skip exercise |
| PATCH | /workouts/:id/exercises/:logId/unskip | Restore exercise |
| DELETE | /workouts/:id/exercises/:logId | Remove exercise |

Only one active workout is permitted per user.

All session operations must validate ownership and permitted status transitions.

Stable exercise log identifiers will replace array-index-based addressing.

## 8. Workout Set Endpoints

| Method | Endpoint |
|---|---|
| POST | /workouts/:id/exercises/:logId/sets |
| PATCH | /workouts/:id/exercises/:logId/sets/:setId |
| DELETE | /workouts/:id/exercises/:logId/sets/:setId |

Set mutations must validate:

- Session ownership.
- Exercise membership.
- Tracking type.
- Weight, repetitions and duration.
- Session status.
- Document revision.

## 9. Cardio Endpoints

| Method | Endpoint |
|---|---|
| POST | /workouts/:id/cardio |
| PATCH | /workouts/:id/cardio/:cardioId |
| DELETE | /workouts/:id/cardio/:cardioId |

Cardio remains optional and supports multiple segments per workout.

## 10. Workout History and Calendar

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /workout-history | Paginated history |
| GET | /workout-history/:id | Historical session |
| GET | /workout-history/:id/summary | Workout summary |
| GET | /calendar | Personal attendance |
| GET | /calendar/today | Today's workout status |

Calendar calculations must use the user's timezone and training schedule.

## 11. Body Measurement Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /body-measurements | Measurement history |
| POST | /body-measurements | Record measurement |
| GET | /body-measurements/latest | Latest measurement |
| GET | /body-measurements/:id | Measurement details |
| PATCH | /body-measurements/:id | Update measurement |
| DELETE | /body-measurements/:id | Delete measurement |

Canonical units are kilograms and centimetres.

## 12. Dashboard and Analytics

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /dashboard | Dashboard summary |
| GET | /analytics/workouts | Workout analytics |
| GET | /analytics/body-composition | Body composition |
| GET | /analytics/body-progress | Measurement trends |
| GET | /analytics/exercises/:id | Exercise performance |
| GET | /analytics/personal-records | Personal records |

Analytics queries must be user-scoped and support bounded date ranges.

## 13. Account Management

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /account/export | Request personal data export |
| GET | /account/export/:id | Export status or authorized download |
| DELETE | /account | Request account deletion |

Sensitive account operations require reauthentication.

## 14. Future API Modules

Reserved module namespaces:

- /ai/conversations
- /ai/recommendations
- /ai/usage
- /health/records
- /health/integrations
- /sync
- /notifications
- /feedback
- /admin

Detailed contracts will be defined during their respective implementation phases.

## 15. Success Response

```json
{
  "success": true,
  "data": {
    "id": "resourceId"
  }
}
```

## 16. Error Response

```json
{
  "success": false,
  "error": {
    "code": "RESOURCE_NOT_FOUND",
    "message": "The requested resource was not found."
  },
  "requestId": "requestId"
}
```

Internal stack traces and sensitive information must never appear in production responses.

## 17. HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Successful request |
| 201 | Resource created |
| 202 | Accepted asynchronous operation |
| 204 | Successful operation without response body |
| 400 | Invalid request |
| 401 | Authentication required |
| 403 | Operation forbidden |
| 404 | Resource unavailable or inaccessible |
| 409 | Duplicate or revision conflict |
| 413 | Request too large |
| 429 | Rate limit exceeded |
| 500 | Internal server error |
| 503 | Service temporarily unavailable |

## 18. Pagination

Initial pagination parameters:

```text
?page=1&limit=20
```

Maximum page size: 50.

Paginated responses:

```json
{
  "success": true,
  "data": [],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

Cursor pagination may be introduced for larger collections.

## 19. Concurrency Control

Workout mutations must preserve optimistic concurrency.

Clients will provide the expected document revision when modifying workout records.

Conflicting updates return HTTP 409 with the error code:

```text
WORKOUT_VERSION_CONFLICT
```

Clients must refresh the affected resource before retrying or resolving the conflict.

## 20. Idempotency

Retryable creation operations and offline mutations should support:

```text
Idempotency-Key: unique-operation-id
```

The backend must associate idempotency records with the authenticated user and operation.

Repeated requests must not create duplicate records or repeat completed operations.

Reusing an idempotency key with a different payload must return a conflict.

## 21. API Security Rules

- Derive userId from the authenticated session.
- Never trust client-provided ownership.
- Validate request bodies, parameters and query strings.
- Enforce resource-level authorization.
- Protect cookie-authenticated mutations against CSRF.
- Apply appropriate rate limits.
- Prevent sensitive API response caching.
- Restrict administrative endpoints.
- Exclude password hashes and session tokens from responses.

## 22. API Versioning

Breaking changes require a new API version or an explicitly documented migration strategy.

The V2 frontend will gradually transition to `/api/v1`.

Existing V1 production APIs must remain unaffected.

## 23. API Documentation

OpenAPI documentation may be introduced alongside implementation.

Request schemas, response schemas, validation rules and authentication requirements must be documented for each implemented endpoint.

## 24. Implementation Status

These endpoints represent proposed API contracts.

No API routes, controllers, authentication services or application code are implemented during Phase 01.