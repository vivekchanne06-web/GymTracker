# GymTracker V2 — API Contracts

## 1. API Architecture

The Phase 02 backend serves a versioned REST API.

- Base path: `/api/v1`
- Data format: JSON
- Authentication: Server-side cookie sessions
- Transport: HTTPS in production
- Database identifiers: MongoDB ObjectId
- Timestamps: ISO 8601 UTC

Existing V1 endpoints will remain unchanged in production.

## Phase 02 backend contract

Use `/api/v1` as the base URL. The authenticated account, profile and fitness router also accepts the `/api` prefix. Authentication endpoints are mounted only under `/api/v1/auth`. `GET /health` is public. Send the session cookie on private requests and a trusted `Origin` on mutations. Reads normally return `{ success: true, data }`. Some mutations return `{ success: true }`. Errors use `{ success: false, message }`. The Google flow uses browser redirects.

| Method | Path | Behavior |
|---|---|---|
| GET | /auth/google | Redirect the browser to Google |
| GET | /auth/google/callback | Consume the bound transaction and set the session cookie on success. Redirect to `/auth/success` or `/login?error=authentication_failed` at `FRONTEND_URL`. |
| GET | /auth/session | Current user ID, role, session ID and expiry |
| GET | /auth/sessions | Active devices and their session IDs |
| DELETE | /auth/sessions/:id | Revoke one owned session |
| POST | /auth/logout, /auth/logout-others, /auth/logout-all | Revoke the current, other or all devices |
| GET | /users/me | Account details and onboarding status |
| GET, PUT, PATCH | /profile | Read profile and latest measurement, save core profile, or update individual fields |
| GET, PATCH | /preferences | Read or update timezone, units, restDays, defaultRestSeconds, preferredSplit, preferAiSplit and cardio |
| GET, PATCH | /onboarding | Read progress or save partial profile fields and nested preferences |
| POST | /onboarding/complete | Complete after saving name, dateOfBirth, height and fitnessGoals |
| POST | /body-measurements | Append a measurement shared by the profile, onboarding and analytics views |
| PUT, DELETE | /workout-plans/:day | Save or archive a numbered day. PUT accepts name, split, exercises and optional cardio |
| DELETE | /account | Send `{"confirmation":"DELETE"}` within 15 minutes of sign-in |

Use ISO date strings, a timezone such as `Asia/Kolkata`, and `metric` or `imperial` display units. `restDays` accepts weekday numbers starting at Sunday (0), including an empty list. Send `lifestyle`, `activityLevel`, `trainingExperience`, `trainingStartedAt`, `availableEquipment`, `trainingPreferences`, `trainingDaysPerWeek`, `existingRoutine` and `previousStrength` as profile or onboarding fields. Preferences do not convert historical measurement values.

The latest measurement is returned under `measurement` in the profile/onboarding view. Send `weight` in kg, profile `height` in cm, and waist and other circumferences in inches. The API accepts `restDays: []` for no fixed rest days. The completion flag persists on the profile. The AI split preference records intent for a future feature.

### Implemented fitness routes

Paths below are relative to `/api/v1`. Route parameters beginning with a colon are placeholders. The shared exercise library is readable by authenticated users; Phase 03 also adds private exercises. Performance results, plans, workouts and derived views are private to the authenticated user.

| Method | Path |
|---|---|
| GET | `/exercises`, `/exercises/:slug`, `/exercises/:slug/alternatives` |
| GET | `/exercises/:slug/previous`, `/exercises/:slug/progress` |
| GET | `/workout-plans`, `/workout-plans/next` |
| GET | `/workouts/active` |
| POST | `/workouts/start`, `/workouts/skip` |
| PATCH | `/workouts/:sessionId/cancel`, `/workouts/:sessionId/finish` |
| POST | `/workouts/:sessionId/exercises` |
| PATCH | `/workouts/:sessionId/exercises/reorder` |
| PATCH | `/workouts/:sessionId/exercises/:exerciseIndex/replace`, `/workouts/:sessionId/exercises/:exerciseIndex/skip`, `/workouts/:sessionId/exercises/:exerciseIndex/unskip` |
| DELETE | `/workouts/:sessionId/exercises/:exerciseIndex` |
| POST | `/workouts/:sessionId/exercises/:exerciseIndex/sets` |
| PATCH, DELETE | `/workouts/:sessionId/exercises/:exerciseIndex/sets/:setNumber` |
| POST | `/workouts/:sessionId/cardio` |
| PATCH, DELETE | `/workouts/:sessionId/cardio/:cardioIndex` |
| GET | `/calendar`, `/calendar/today` |
| GET | `/workout-history`, `/workout-history/:sessionId`, `/workout-history/:sessionId/summary` |
| GET | `/body-measurements`, `/body-measurements/latest` |
| GET, PATCH, DELETE | `/body-measurements/:measurementId` |
| GET | `/body-analytics/composition`, `/body-analytics/progress`, `/dashboard` |

Workout history accepts `page`, `limit` and `status`. Defaults are page 1, limit 10 and status `Completed`. The maximum limit is 50. The response contains `data.workouts` and `data.pagination`. Plans rotate through the user's unarchived numbered days after the last completed day. Calendar classification uses their timezone and selected rest days.

## Phase 03 exercise catalog

All routes require an authenticated session and trusted origin for mutations. Paths are relative to `/api/v1`; the existing `/api` alias remains supported.

| Method | Path | Behavior |
|---|---|---|
| GET | `/exercises` | Search/filter the shared catalog and the requesting user's active private exercises |
| GET | `/exercises/:slug` | Resolve shared or owned private exercise, including archived records for history |
| GET | `/exercises/:slug/alternatives` | Active, accessible alternatives only |
| GET | `/custom-exercises` | List only the current user's active private exercises |
| POST | `/custom-exercises` | Create private exercise (201) |
| PATCH | `/custom-exercises/:id` | Update allowed fields on an owned active exercise (200) |
| DELETE | `/custom-exercises/:id` | Archive rather than physically delete (200) |

List filters: `search` (literal case-insensitive name substring), `muscleGroup` (primary or secondary), `equipment`, `exerciseType`, `trackingType`, `category`, `movementPattern`, `difficulty`, `page` (1–100, default 1), `limit` (1–200, default 200). Filters are combined. Results are ordered by name then slug. The existing array envelope is preserved: `{success:true,data:[...],pagination:{page,limit,total,totalPages}}`. Existing clients may continue reading `data`; clients with more than 200 visible records must navigate pages.

Private create payload:

```json
{
  "name": "Single Arm Band Row",
  "primaryMuscles": ["Back"],
  "secondaryMuscles": ["Biceps"],
  "equipment": "Resistance Band",
  "exerciseType": "Compound",
  "category": "Strength",
  "movementPattern": "Horizontal Pull",
  "difficulty": "Beginner",
  "trackingType": "Resistance and Reps",
  "perSide": true,
  "instructions": ["Brace your torso.", "Pull the elbow back with control."],
  "alternatives": ["band-row"]
}
```

PATCH accepts partial exercise fields. IDs, slug, owner, normalized name and archive state are server-controlled; duplicate active names for one owner return 409. Other users' detail, progress, update and archive requests return 404. Attempts to reference another user's private exercise in a plan or alternatives fail validation. Shared records remain read-only.

New tracking types: `Duration and Distance`, `Duration and Resistance`, `Resistance and Reps`. Workout set PATCH accepts `distance` in km and `resistance` as a non-negative equipment level; completed sets must supply the metrics required by their tracking type. Existing weight/reps/duration and dedicated cardio tracking remain unchanged. When omitted, new plan options and extra exercises use the catalog's `perSide` default. New workout logs snapshot the exercise name; archived records remain usable by existing saved plans but cannot be selected into new plans or extra exercises.

<details>
<summary>Historical Phase 01 API proposals and deferred endpoints</summary>

The tables and payloads below are the original design record. In particular, custom exercises, templates, account export, asynchronous jobs and the proposed error envelope are outside the Phase 02 contract. Use the implemented Phase 02 and Phase 03 tables above for frontend integration.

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

</details>
