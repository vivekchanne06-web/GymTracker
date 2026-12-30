# GymTracker V2 — API Contracts

See the [frontend matrix](13-FRONTEND.md) for the routes used in Phase 13. The client normalizes a configured /api suffix to /api/v1 for the auth router. Workout mutations send version from the session's __v. Program edits use version. Coach decisions and workout suggestions use separate endpoints and preconditions.

## 1. API Architecture

The V2 backend serves a versioned REST API. The implemented Phase 04 contract below supersedes older numbered-day write endpoints.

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
| PUT, DELETE | /workout-plans/:day | Historical Phase 02 numbered-day writes; retired in Phase 04 (HTTP 410). Use the program endpoints below. |
| DELETE | /account | Send `{"confirmation":"DELETE"}` within 15 minutes of sign-in |

Use ISO date strings, a timezone such as `Asia/Kolkata`, and `metric` or `imperial` display units. `restDays` accepts weekday numbers starting at Sunday (0), including an empty list. Send `lifestyle`, `activityLevel`, `trainingExperience`, `trainingStartedAt`, `availableEquipment`, `trainingPreferences`, `trainingDaysPerWeek`, `existingRoutine` and `previousStrength` as profile or onboarding fields. Preferences do not convert historical measurement values.

The latest measurement is returned under `measurement` in the profile/onboarding view. Send `weight` in kg, profile `height` in cm, and waist and other circumferences in inches. The API accepts `restDays: []` for no fixed rest days. The completion flag persists on the profile. The AI split preference records intent for a future feature.

### Phase 07 — Optional self-reported previous strength

`PUT/PATCH /profile` and `PATCH /onboarding` accept optional `previousStrengthEntries` (maximum 50 distinct exercise slugs). Omit the field to preserve existing entries; send an empty list to clear it; a nonempty list replaces the previous list atomically with the other profile fields. It is not a preferences field. Example (use a valid exercise slug from the owner's catalog):

```json
{
  "previousStrengthEntries": [
    {
      "exerciseSlug": "barbell-bench-press",
      "weight": 60,
      "loadUnit": "kg",
      "loadBasis": "total-external",
      "reps": 8,
      "performedOn": "2026-06-30"
    }
  ]
}
```

The optional `performedOn` is a real local calendar date (YYYY-MM-DD), no later than today in the profile timezone. Omission means age is unknown. Values must be finite JSON numbers; reps are positive integers and duration is in seconds, distance in km. Required metric combinations follow the catalog tracking mode: weight + reps; reps; duration; weight + duration; duration + distance; duration + resistance; resistance + reps. Bodyweight/calisthenics reps or duration can optionally report a loaded or assisted reading. A weight requires explicit `loadUnit` (`kg` or `lb`) and compatible `loadBasis` (`total-external`, `per-dumbbell`, `per-side`, `added-bodyweight`, `assistance`). No inferred implement count, assistance, machine equivalence, individual side or conversions. Validation bounds are data sanity checks, not recommendations: weight 0–3000 in the stated unit, reps 1–10000, duration 1–86400 seconds, distance 0–1000 km, resistance 0–10000 (equipment-specific). Extraneous fields and unavailable exercise slugs are rejected with HTTP 400.

Responses and owner exports include the structured entries with server-derived `source: "self-reported"`, `trackingType`, `equipment`, `exerciseType` and `perSide` metadata. Do not include these read-only fields in a write request. Existing free-form `previousStrength` stays unchanged and never becomes model-facing text. These provisional observations are not workouts, sets, PRs or verified performance. No AI request is made by profile or onboarding writes.

### Phase 07 — Internal recommendation output contract (not an HTTP API yet)

The strict Groq JSON schema `gymtracker_workout_recommendation_v1` and its derived TypeScript type `WorkoutRecommendationOutput` define version `workout-targets-v1` with required `schemaVersion`, `exercises`, `cardio` and `optionalSuggestions`. The response binds each exercise alternative to `slotIndex` + `optionIndex` + `exerciseRef`, with catalog tracking mode and planned per-side flag. Separate cardio rows bind `cardioIndex` + `type`. All indexes are zero-based in the exact upcoming-workout context, not persistent database IDs. Repeated exercises/types in different positions receive separate rows. Missing or duplicate options invalidate the whole output; all alternatives are choices, not cumulative workout volume.

Each row contains action, reason, evidence references, limitations and safety notes. Exercise rows also contain a self-report usage flag and nullable targets for load (range, kg/lb, load basis, implement count), repetitions, sets, rest seconds, duration seconds, distance km, speed km/h, pace seconds/km, incline percent, resistance, assistance level and request-local equipment/band context. Separate cardio rows use duration/distance/speed/pace/incline/resistance. Numeric ranges are `{ "min": number, "max": number }` (equal endpoints express a single value). Reps/duration are integer range endpoints; sets/rest seconds are nullable integers. Every inapplicable or unsupported target must be null, not omitted, zero-filled or guessed. The `no-target` action requires all targets null. Optional suggested program changes remain non-executable text.

The shape and plan binding are validated locally; a valid response is still untrusted and cannot be saved, displayed or applied until the recommendation policy, workout-safety gates, consent and current-context revalidation are implemented. No public recommendation endpoint or API response finalization at this checkpoint.

### Phase 07 — Versioned AI consent (implemented)

Authenticated routes (relative to `/api/v1`; existing `/api` alias also supported):

| Method | Route | Behavior |
|---|---|---|
| GET | `/ai/consent` | Return the current server disclosure and effective account consent state |
| PUT | `/ai/consent` | Explicitly accept that exact disclosure at the current state revision |
| DELETE | `/ai/consent` | Revoke AI consent; no body or an empty JSON object |

All routes use the existing authenticated owner, CSRF/origin checks, API rate limit and no-store headers. Query parameters are not accepted. There is no consent on signup/onboarding and `preferAiSplit` cannot grant it. A nonexistent consent record returns `enabled:false`, `status:"not-granted"`, `revision:0`. Other states are `granted`, `revoked` and `renewal-required` (accepted a different disclosure version). Every response returns current `disclosure` and `state`: effective `enabled`, status, revision, acceptedVersion, grantedAt and revokedAt. Presence of a prior grant is not permission when its version differs or it is revoked.

To grant consent, the client must first display the current disclosure and send only these fields after an explicit affirmative action (substitute the exact version and revision from GET):

```json
{
  "accepted": true,
  "disclosureVersion": "<current disclosure.version>",
  "expectedRevision": 0
}
```

No client-supplied owner, consent timestamps or grant record is accepted. Granting an already-current grant at its current revision is a no-op. Every explicit revocation advances its revision (even from the initial disabled state), invalidating any stale grant request. Refresh the state before regranting. Invalid request returns HTTP 400 (`INVALID_INPUT`); a stale disclosure or revision returns 409 (`VERSION_MISMATCH` or `STATE_CHANGED`); inactive account or absent permission returns 403 (`ACCOUNT_UNAVAILABLE` or `CONSENT_REQUIRED`); unreadable/malformed persisted state or storage failure returns 503 (`UNAVAILABLE`). Auth/CSRF failures retain existing API conventions. No inference route is implemented here.

Consent is shared across the same user's devices and independent of their routine preferences or profile. The last consent record is in the authenticated profile export under `account.aiRecommendationConsent` when present, is excluded from normal account/auth projections, and is removed with the account. Revocation does not delete workout records or recall requests already transmitted to Groq. It does not certify provider data deletion.

### Phase 07 — Required current safety check-in

`GET /api/v1/ai/check-in` (also the existing `/api/ai/check-in` alias) requires the authenticated active owner's current AI consent. It returns `data.form` with the version, question definitions, allowed answers and explanation, and `data.target` with the server-resolved next program/day, current plan version and scheduled date. No query parameters or client-selected plan IDs; no exercise-history scan, record write, or model call. Fetching the form is not authorization.

The future generation endpoint will accept the check-in **inline with each new inference request**, not through a standalone submission/storage endpoint. Example shape (use the exact returned target, including version zero when applicable):

```json
{
  "version": "workout-check-in-v1",
  "target": {
    "programId": "<upcoming program id>",
    "dayId": "<upcoming day id>",
    "planVersion": 0,
    "scheduledDate": "<upcoming local date>"
  },
  "fatigue": "moderate",
  "recovery": "fair",
  "symptoms": {
    "chestPainOrPressure": "no",
    "unusualBreathlessness": "no",
    "dizzinessOrFaintness": "no",
    "significantPainOrInjury": "no",
    "otherConcerningSymptoms": "no"
  }
}
```

The user must answer about their current state. Fatigue accepts low/moderate/high/unsure; recovery good/fair/poor/unsure; each symptom no/yes/unsure. All exact fields required, no coercion, free text, client timestamps, owner, defaults or missing answers. The local gate pauses inference for any positive concerning symptom, any uncertain response, high fatigue or poor recovery; these are deliberately conservative availability rules, not medical screening/clearance or exercise prescriptions. Manual tracking remains available, and a pass does not imply safe exercise or that historical discomfort has resolved. Current answers apply at generation time, not as clearance for a future scheduled date.

Errors: 400 `CHECK_IN_REQUIRED` or `INVALID_CHECK_IN`; 409 `CHECK_IN_VERSION_CHANGED`, `CHECK_IN_TARGET_CHANGED`, `CHECK_IN_CONTEXT_CHANGED`, `CHECK_IN_EXPIRED`, `CHECK_IN_USED`, or `NO_UPCOMING_WORKOUT`; 422 `CHECK_IN_CONCERN`, `CHECK_IN_UNCONFIRMED`, or `CHECK_IN_READINESS_DEFERRED`; 503 `CHECK_IN_UNAVAILABLE`. Standard consent/authorization failures still apply. Safety errors carry generic guidance/code without any raw answers. A failed check-in does not create or invalidate workout records.

Internally `prepareCheckedWorkoutContext` must validate consent, complete current answers and current scheduled target before expensive history assembly. It binds the completed server-side projection, consent revision and target to a single-use, five-minute receipt, rechecked before/after the provider request. This receipt and all check-in answers remain local; there is no persisted submission, browser receipt, provider payload field, or public inference endpoint in this checkpoint. Existing consent disclosure is unchanged because external data scope is unchanged. Fresh answers are required for explicit regeneration, including after a failed inference attempt.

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

Workout history accepts `page`, `limit` and `status`. Defaults are page 1, limit 10 and status `Completed`. The maximum limit is 50. The response contains `data.workouts` and `data.pagination`. Legacy reads fall back to rotation through unarchived legacy days when no V2 program is active. V2 reads use the active program and its schedule. Calendar classification uses the user's timezone and selected rest days, plus recorded session status and V2 scheduling rules.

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

## Phase 04 — Workout programs and scheduling

All endpoints below require the authenticated session; state-changing operations require a trusted Origin. Paths are relative to `/api/v1` (and the existing `/api` alias). The session supplies `userId`; request values cannot assign ownership or template provenance.

### Program and template endpoints

| Method | Path | Behavior |
|---|---|---|
| GET | `/workout-plans/programs` | List owned programs; `includeArchived=true` includes archived records (200) |
| POST | `/workout-plans/programs` | Create a manual program (201) |
| GET | `/workout-plans/programs/:id` | Read an owned program (200) |
| PUT | `/workout-plans/programs/:id` | Replace editable program fields, with current `version` (200) |
| DELETE | `/workout-plans/programs/:id` | Archive rather than delete (200); clears matching active pointer |
| POST | `/workout-plans/programs/:id/activate` | Activate an owned published, non-archived program (200) |
| POST | `/workout-plans/programs/:id/deactivate` | Clear the matching active pointer (200) |
| POST | `/workout-plans/programs/:id/duplicate` | Copy program with new day IDs and remapped weekday assignments; optional `name` (201) |
| PATCH | `/workout-plans/programs/:id/schedule` | Update top-level scheduling fields with current `version` (200) |
| GET | `/workout-templates` | List shared templates (200) |
| GET | `/workout-templates/:id` | Get a template (200) |
| POST | `/workout-templates/:id/copy` | Create an independent owned program from the template; optional `name` (201) |
| GET | `/workout-plans/schedule/current` | Resolve the schedule for today's local date (200) |
| GET | `/workout-plans/schedule/next` | Find the next scheduled workout within 30 calendar days (200) |

Template IDs: `full-body`, `upper-lower`, `push-pull-legs`, `bro-split`, `arnold-split`, `strength`, `powerbuilding`, `calisthenics`, `home-workout`, `hybrid`, `custom`. The custom template creates an empty draft. There is no AI generation endpoint in Phase 04.

Example create request:

```json
{
  "name": "My Strength Program",
  "days": [
    {
      "name": "Chest",
      "muscleGroups": ["Chest"],
      "exercises": [
        {
          "name": "Flat Press",
          "sets": 3,
          "warmupSets": 1,
          "options": [
            {
              "exerciseSlug": "barbell-bench-press",
              "minReps": 8,
              "maxReps": 12,
              "restSeconds": 90
            }
          ]
        }
      ]
    }
  ],
  "schedule": {
    "mode": "rotation",
    "weekdays": [],
    "advanceOnSkip": false,
    "paused": false
  },
  "isDraft": false
}
```

Optional program fields include `description`. Day fields include stable `_id` (supply on edit to preserve identity), `split`, `muscleGroups` and `cardio`. Exercise options support optional `minReps`/`maxReps`, `minDuration`/`maxDuration`, `restSeconds`, `perSide`, `targetWeight`, `targetDistance` and `targetResistance` subject to tracking compatibility. The service defaults rest and per-side configuration from the profile/catalog where omitted. `isDraft` defaults to true on creation; published programs must have usable days. Source, IDs and archival state are server-controlled apart from stable day references in the editable payload.

On PUT, send the editable program (including `name`, `days` and `schedule`) plus its current numeric `version`; omitted `isDraft` is retained. Program versions change on saves; stale versions return 409. A published program cannot return to draft. Activation/deactivation return `data.activeWorkoutPlanId` and `data.deactivated` respectively. Activation/deactivation are blocked during an unfinished workout; archiving checks unfinished workouts associated with the program. Invalid input returns 400; nonexistent or other-user resources return 404.

### Schedule semantics

- `rotation`: choose the next stored day after the last completed or explicitly advancing skipped workout.
- `fixed-weekly`: assign days using `weekdays: [{ weekday: 1, workoutDayId: "<day ID>" }]`, with Sunday = 0 and Saturday = 6. Unassigned weekdays are rest days; assignments must be distinct and reference days in the same program.
- `flexible-weekly`: follow rotation while counting completed local training dates in the Monday-start week against profile `trainingDaysPerWeek` (1–7).
- `paused` and profile `preferences.restDays` are respected. PATCH schedule sends a partial object at the top level with `version`, e.g. `{"version":0,"paused":true}`. Clear weekday assignments when switching away from fixed-weekly.
- Current schedule returns `date`, `timezone`, `status`, `programId`, `programName`, `day`, `restDays`, `trainingDaysPerWeek`, `completedThisWeek` and `rescheduledWorkout`. Status values: `workout`, `rest`, `paused`, `freestyle`, `weekly-target-reached`, `no-workout`, `rescheduled`.
- Next schedule returns `date`, `timezone`, `programId`, `programName` and `day`, or null when no planned day is found. It excludes today's date when already occupied. Calendar/day session status is separate from schedule resolution.

### Workout sessions and history

`POST /workouts/start` accepts optional `freestyle: true` to start without a planned day. Without an active V2 program, the server can fall back to legacy plans where present, otherwise to freestyle. An active session is resumed before creating another; configured rest days and completed/skipped training dates prevent starting another session that day.

`POST /workouts/skip` accepts optional `reason`, `action` (`skip`, `rest`, `reschedule`; default `skip`), `advanceRotation` (boolean), and `rescheduledTo` (YYYY-MM-DD, required for reschedule). Reschedule must be a future local date within 30 days, not a configured rest day, with a scheduled program day and no other pending reschedule. Rest and reschedule do not advance rotation. Skip uses the explicit override or the program's default.

Completed workout sessions require at least one completed set or positive logged cardio duration. New sessions include optional program and day IDs, plan version, local date, timezone, skip metadata and an embedded plan snapshot. Historical sessions remain readable when the program changes or is archived. Missing-day attendance classifications are inferred at read time from current preferences, not immutable history.

### Compatibility

GET `/workout-plans` projects the active V2 program's days into the original plan shape, or reads legacy plans when no active V2 program exists. GET `/workout-plans/next` returns the next enriched planned day or null. PUT and DELETE `/workout-plans/:day` return 410 after the V2 migration; use the program API. No frontend program management or snapshot-aware display integration has been implemented.

<details>
<summary>Historical Phase 01 API proposals and deferred endpoints</summary>

The tables and payloads below are the original Phase 01 design record, not the current API contract. Use the implemented Phase 02–04 sections above for frontend integration. Account export, asynchronous jobs, AI and other deferred endpoints remain proposals.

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

## Phase 05 — Workout tracking

Paths below are relative to `/api/v1` or the existing `/api` alias. Use the authenticated session cookie and a trusted `Origin` for mutations. `version` is the last session `__v` read by the client. New mutation clients should send it. Stale writes return HTTP 409 and inaccessible sessions or private exercises return HTTP 404.

| Method and path | Contract |
|---|---|
| `POST /workouts/start` | Accepts `mode` of `scheduled`, `freestyle` or `unscheduled`. The legacy `freestyle` flag remains supported. For an unscheduled workout, optionally supply an owned, published `programId` and `workoutDayId` to seed exercises. |
| `GET /workouts/active` | Returns the owned active session, including a paused session. If the latest completed set has a known rest plan, `restTimer` carries its references, `completedAt`, `plannedRestSeconds` and `endsAt`. |
| `PATCH /workouts/:id/pause` and `/resume` | Require `version`. The workout keeps its active slot while paused. The server records and accumulates pause time. |
| `PATCH /workouts/:id/finish` and `/cancel` | Accept optional `version`. Finish accepts `outcome: "completed"` or `"partial"` plus optional `notes`. A finish requires completed exercise work or positive-duration cardio. |
| `POST /workouts/:id/exercises` | Adds a visible `exerciseSlug`, optional `sets`, `perSide`, `plannedRestSeconds` and `version`. Planned rest defaults to the current user preference for extras. |
| `PATCH /workouts/:id/exercises/:ref/replace` | Accepts `newExerciseSlug` and optional `reason` and `version`. A snapshotted alternative is accepted as before. Send `substitution: true` for a visible replacement outside the planned options. Recorded sets remain with the original exercise. |
| `PATCH /workouts/:id/exercises/:ref/skip`, `/unskip` and `/notes` | Set the exercise disposition or edit its notes. Notes accepts `null` to clear. |
| `PATCH /workouts/:id/exercises/reorder` | Accepts zero-based `fromIndex` and `toIndex` and supports `version`. |
| `DELETE /workouts/:id/exercises/:ref` | Removes an exercise with no recorded sets. Send `removePlanned: true` to remove a planned entry from this workout. The saved program and session snapshot are preserved. Permanent edits use the program API. |
| `POST /workouts/:id/exercises/:ref/sets` | Adds a set. The body may contain the same fields as a set update. |
| `PATCH /workouts/:id/exercises/:ref/sets/:set` | Edits a set, including actual metrics and disposition. |
| `DELETE /workouts/:id/exercises/:ref/sets/:set` | Removes a set and renumbers the remaining display positions. |
| `PATCH /workouts/:id/exercises/:ref/sets/reorder` | Requires `version`, `fromSetNumber` and `toSetNumber` using current one-based set positions. The stable set IDs and planned set numbers stay with their entries. |
| `POST /workouts/:id/cardio` and `PATCH /workouts/:id/cardio/:index` | Record actual duration in minutes and optional distance, incline, resistance, speed, calories and source. Cardio entries can also be removed via `DELETE`. |
| `PATCH /workouts/:id/feedback` | Send `{version, feedback}`. Feedback fields are `difficulty`, `energy` and `fatigue` from 1 to 5, optional `completionPercent` from 0 to 100, `notes` and up to 20 `discomfort` entries with `exerciseSlug`, `severity` from 0 to 10, and optional notes. `feedback: null` clears feedback. |
| `GET /workout-history` and `/workout-history/:id` | Lists or reads owned sessions. The list supports inclusive local dates `from` and `to` in YYYY-MM-DD, `programId`, `exerciseSlug`, `status`, `page` and `limit`. `status=all` lists terminal statuses. The default remains completed sessions. Limit is at most 50. |
| `PATCH /workout-history/:id/correction` | Requires `version` and `fields`. Supply `exercise` and `set` references to correct actual data or set notes in a completed or partial workout. Omit both references and send `fields: {notes}` to correct workout notes. Completion state and timestamps stay fixed. |
| `GET /exercises/:slug/previous?workingOnly=true` | Returns the latest matching workout with a completed working set, including partial workouts. Known warm-ups and other explicit set types are excluded. Legacy non-warm-up sets remain eligible. |

Exercise references accept a stable `exerciseId` or the existing zero-based position. Set references accept a stable `setId` or the existing one-based set number. Use stable IDs with a fresh revision when editing across devices. `Idempotency-Key` is supported on starts and set creation. Reuse the same key and payload when retrying a request, including following a lost connection. Set creation retains up to 512 receipts per session, including after delete. A reused key with a different payload returns HTTP 409.

The set `status` is `pending`, `completed`, `skipped` or `incomplete`. The legacy `completed` boolean is still accepted. Optional `setType` labels are `warm-up`, `working`, `drop`, `back-off` and `failure`. These labels describe the recorded work. `rpe` from 0 to 10, whole-number `rir`, `actualRestSeconds` and notes are optional. `completedAt` is provided by the server on completion. Optional metrics can be cleared with `null`, subject to the required fields for completed sets. Tracking mode determines which metrics are accepted and which are required. Cardio distance is in km, speed in km/h, incline in percent and reported calories in kcal. Calories can optionally carry `calorieSource` of `user` or `equipment`.

### Recorded load and training volume

| Field or basis | Interpretation |
|---|---|
| `loadUnit` | `kg` or `lb` for entered mass. Missing units preserve the legacy kilogram convention. Raw entries stay in their original unit. Derived volume uses kilograms multiplied by actual repetitions. |
| `total-external` | Total external load moved in one repetition. |
| `per-dumbbell` | Weight of one dumbbell. `implementCount` must be 1 or 2, the number moved in a single repetition. |
| `per-side` | On a unilateral exercise, weight moved by the working side. On bilateral plate-loaded equipment, weight on one side. Supply `equipmentWeight`, including explicit zero, to calculate a total for bilateral equipment. |
| `added-bodyweight` | External load added to a bodyweight movement. `additionalWeight` carries that amount. Bodyweight remains a separate observation. |
| `assistance` | Assistance offsets work. `assistanceWeight` and `assistanceLevel` remain separate from external-load volume. Resistance and band labels keep their equipment-specific meaning. |

For unilateral work, `left` and `right` can record actual side metrics and an explicit side-specific weight. Each present side contributes only its recorded work. Supply either combined repetitions or side-specific repetitions. The legacy `perSide` flag continues to interpret undifferentiated repetitions as equal work on both sides. Existing ambiguous loads retain legacy behavior. A bilateral per-side load with unknown equipment weight remains visible as raw data and contributes no derived external-load volume.

A full scheduled finish advances the rotation once. Partial scheduled work records attendance and consumes the current occurrence while leaving that rotation day due next. Explicit freestyle and unscheduled workouts can share a local date with scheduled work and do not advance rotation. Attendance is one record per local training date. A workout started before midnight retains its original date and timezone.

## Phase 06 — Analytics

Paths below are relative to /api/v1 or the existing /api alias. Successful reads use {success, data}. Authentication and owner checks are mandatory. Invalid inputs return 400, inaccessible private resources 404, stale edits 409 and missing authentication 401. The existing CSRF origin check applies to mutations.

| Method and path | Result or input |
|---|---|
| GET /dashboard | Retains legacy fields and adds activeProgram and analytics. Recent work includes partial sessions. Current state and recent activity remain current even when range analytics are filtered. |
| GET /analytics/workouts, /analytics/volume, /analytics/workload | Read data.result for typed set counts, volume by exercise, duration, effort, feedback, daily, weekly and monthly series and equal-period comparisons. |
| GET /analytics/muscle-groups, /analytics/consistency | Involvement, metadata sources and program coverage, or observed attendance, known occurrences, weekly targets and interruptions. |
| GET /analytics/cardio, /analytics/goals | Per-modality pace, speed, records and reported calories, or selected goal signals. |
| GET /analytics/personal-records | Lifetime by default. An explicit window returns selected-period bests. Inspect scope. |
| GET /exercises/:slug/history | Complete paginated completed and partial sessions for the performed slug. Include set details, raw and normalized values, plan and substitution lineage. workingOnly=true selects strict completed working sets. |
| GET /exercises/:slug/previous, /progress, /strength-profile | Previous retains workingOnly. Progress and strength profile return per-comparison-group records, sufficiency, effort, latest sets and trends. Compact history retains 90 session rows. Follow history cursors for older details. |
| GET /workouts/active/context | Optional exerciseId selects an existing instance. Returns active context or null. |
| PATCH /workouts/:id/exercises/:ref/equipment | Send version and equipmentContextId of 1–64 letters, digits, underscores or hyphens before logging. |
| GET /workout-history/:id/summary | Distinct time fields, rest, working totals, missing load count and legacy summary. |
| PATCH /workout-history/:id/correction | Existing version and fields contract. Without set refs send durationSeconds for corrected unpaused time within elapsed time, null to reset, or cardio with zero-based index and changed metrics. With exercise alone send exerciseSlug for a compatible movement with the same tracking, equipment, type and laterality. Discomfort references block identity changes. Attendance and original targets remain fixed. |
| POST /body-measurements | At least one supported metric, for example {"waist":32}. Weight is optional. |
| GET /body-measurements, /body-analytics/progress, /body-analytics/composition | List retains data array with top-level nextCursor. Progress exposes metrics independently and the most recent 365 rows. Composition labels bodyFatSource. |
| GET /account/export/:section | profile, exercises, workouts, programs or measurements. Use returned data.nextCursor as cursor for subsequent pages. Up to 20 entries. |

Use range=current-week, previous-week, current-month, last-7, last-30, last-90, last-180 or last-365. Alternatively provide inclusive from and to dates in YYYY-MM-DD. Reports default to 30 local days with a 366-day maximum. History, exercise profiles and measurement progress allow older windows. Use programId and exerciseSlug on applicable reports. Historical reads support a UTC asOf timestamp ending in Z. See [replay limitations](08-ANALYTICS.md).

Exercise history and measurement pages accept order=asc or desc and limit=1–50, default 20 descending. Repeat the same filters with the returned cursor until null. Cursors use date milliseconds and an ID tie-breaker. Detailed exercise and export pages can end early around 4 MiB. The first item is always eligible. Aggregate scans have time limits and a 10,000-document budget including comparison windows. Narrow the query on overflow. A maximum of 500 comparison groups and 500 record keys per group applies. Zero matching rows produce empty lists, zero counts and unavailable observed metrics. The existing client does not yet consume these additions.

### Phase 07 — Internal prompt and semantic validation checkpoint

The internal `generateValidatedWorkoutRecommendation(owner, consent, prepared, maxCompletionTokens)` boundary accepts only the server-approved checked preparation and consent snapshot. It supplies the fixed prompt/schema to the existing Groq adapter, consumes the safety receipt, and validates the returned JSON before emitting `{ provider, model, usage, latencyMs, promptVersion, policyVersion, recommendation }`. The last field preserves the approved structured targets and evidence references, but explanations are server-rendered and optional suggestions are empty under policy `recorded-comparable-v1`. Never return the raw model output. `INSUFFICIENT_EVIDENCE` and `UNSAFE_TARGET` are redacted semantic failures, not an instruction for a client retry; there is no public generation endpoint yet.

Numerical load/assistance/resistance must be supported by the latest eligible recent comparable recorded working-set session (up to 90 days old), citing an exact matching set and equipment/basis/unit/side/implement or band configuration. Self-reported strength, old PRs, legacy ambiguous weights, planned weights and unrelated feedback do not suffice. Until progression safety bounds and equipment increments are approved, load increases are blocked, paired effort is bounded by the same recorded set, and device-specific assistance/resistance levels can only repeat observed values. Non-load targets remain bounded by relevant plan/recorded evidence; recent exercise-specific discomfort requires a no-target row. These are interim product validation rules, not medical safety guarantees. Unsupported output fails as a whole; local manual tracking remains unchanged.

### Phase 07 — Optional equipment increments and bounded AI load progression

The existing authenticated program create/update requests now accept an optional `days[].exercises[].options[].loadProgression` object. Example synthetic configuration (not a recommended workout):

```json
{
  "equipmentContextId": "rack-1",
  "unit": "kg",
  "basis": "total-external",
  "increment": 2.5,
  "maxLoad": 100,
  "implementCount": null
}
```

Use the same owner-defined equipment context ID as recorded independently for the actual workout exercise. The owner declares that the next regular increment is available through `maxLoad` in the exact raw unit and basis. Per-dumbbell configurations require implementCount 1 or 2; other bases omit it or use null. Positive finite increment and maximum (up to six fractional digits and 10,000 raw units as a data-quality bound) are required. Unknown properties, malformed IDs, incompatible catalogue/tracking/basis options, assistance, band/device-level resistance and unrecognized units are rejected. Added bodyweight requires kg and non-per-side work. Omit or set null to clear on full program replacement. Existing plan version checks, ownership, duplication, archival and snapshot semantics apply; declaration updates change the plan version. No default increment, new catalogue endpoint, or automatic copying to actual workout sets.

Provider context `fixed-recent-lifetime-v4` projects the per-option declaration as `{ source: "owner-declared-equipment", equipmentContextRef, unit, basis, implementCount, increment, maxLoad }` or null. Raw equipment IDs are never transmitted. The consent disclosure now explicitly includes these availability fields, producing a new fingerprint; older grants must be renewed before any new inference.

Prompt `gymtracker-workout-prompt-v2` / policy `recorded-comparable-v2` can accept an AI-selected `increase-load` for ordinary physical loading with a matching declaration and three distinct complete recent comparable training days within 30 days, each cited, with the latest no older than 14 days and no gaps over 14 days. All matching visible working sets must use the same positive raw reading/configuration, meet planned upper reps/duration and the proposed effort, and have RPE <= 8 or RIR >= 2 (both when present). Reject missing or inconsistent effort, partial/truncated history, ambiguous bilateral/bar configuration, recent discomfort/high fatigue/low energy, and simultaneous increases in sets or paired reps/duration or reductions in planned/recorded rest. Accept only a single exact model-selected load one declared increment above the shared reading, <= declared max and <= 10% above that reading. These intentionally restrictive validation bounds are product rules, not an exercise prescription or a guarantee. The backend neither calculates a recommendation nor rounds, silently repairs or retries rejected output. Increments are user-declared and must be confirmed available before use; no model-only estimate, physical-assistance increase, or device-resistance increase. A missing declaration leaves existing maintain/reduce/null behavior available. No public generation route yet.

### Phase 07 — Fixed single-request token budget

The internal signatures above are superseded: `generateValidatedWorkoutRecommendation(owner, consent, prepared)` and `generateConsentedStructured(owner, consent, prepared)` no longer accept any caller-supplied prompt, schema or completion-token count. The former returns `requestBudget` in addition to the previously documented metadata and validated recommendation. Prompt version is `gymtracker-workout-prompt-v3`; semantic policy remains `recorded-comparable-v2`.

| Budget field | Fixed whole-workout policy |
|---|---:|
| Estimated input ceiling | 81,920 tokens, including 4,096 reserved overhead |
| Maximum completion | 16,384 tokens, including model reasoning |
| Estimated input + maximum completion ceiling | 98,304 tokens |
| Reasoning effort | medium |
| Requests per authorized generation | At most one; zero if preflight fails |

`requestBudget` contains policy version (`whole-workout-budget-v1`), serialized request UTF-8 bytes, reserved overhead, estimated input and total, and configured maxima. The estimate counts every serialized byte of the complete request (including prompt, escaped context, strict response schema and options) as one possible token and adds the reserve. This is a conservative local proxy, not an exact provider token count or a guarantee about hidden model formatting. Thus the effective serialized request ceiling is 77,824 bytes; the existing raw context bounds also apply. Provider-reported input/output/total usage remains separate and nullable. The backend neither truncates approved context nor drops alternatives to fit; the full response is required. `REQUEST_BUDGET_EXCEEDED` retires the single-use safety receipt before any SDK request, `COMPLETION_LIMIT_REACHED` rejects length-truncated output, and `USAGE_BUDGET_EXCEEDED` discards output if reported usage exceeds policy. An already-incurred external request cannot be undone. No automatic retries or alternate providers; the 30-second transport timeout remains. These are internal error codes until the generation API is designed.

The policy sits below the [published model limits](https://console.groq.com/docs/model/openai/gpt-oss-120b); it is not a rate-limit or spend budget. Groq's [rate limits](https://console.groq.com/docs/rate-limits) depend on account and tier, and even a request below our ceiling may be rejected. Actual account limits, real token usage, completion sufficiency and latency for large workouts have not been verified. The full 48-option response has been tested with synthetic mocked SDK output, not live inference. No disclosure or consent-version change because no additional user data is transmitted.

### Phase 07 — Durable generation and account export checkpoint

Internal future route boundary: `generateDurableWorkoutRecommendation(owner, checkIn, regeneration?)`. The server obtains authenticated owner identity, current consent, exact upcoming target and the required inline check-in via existing gates. Omit regeneration for first generation or exact-context reuse. Explicit regeneration/retry supplies exactly `{ expectedAttempt: number }`, the last observed positive attempt number (including unsuccessful claims), not a caller-selected version, force flag, arbitrary target, recommendation, prompt or token limit. A success returns server-internal `{ reused, currentVersion, attemptNumber, revision }`. Do NOT expose the raw internal revision (including private binding IDs or digest) directly as a future recommendation UI payload. Future public retrieval/status/decision contracts are pending.

Initial claim creation is unique by owner/program/day/scheduled local date. Plan-version or context changes make the previous result ineligible for reuse; the older immutable version remains available as history. Default requests never silently regenerate on a changed context, failure or expired claim; an exact surviving current result can still be reused after a failed retry if no active claim exists. An explicit, fresh check-in and matching expectedAttempt are required to create another claim. Concurrent initial requests may reuse the already-completed exact winner or return a conflict, never automatically reacquire. A generation/reuse checks the exact fingerprint including authorized context, local source mappings/revisions, consent and implementation versions, and rebuilds bounded context before returning/releasing a new result. Context changes reject the result. Freshness compares what the builder can observe; source reads and consent checks are not a transactional snapshot.

Internal redacted errors: `INVALID_GENERATION_REQUEST`, `GENERATION_IN_PROGRESS`, `REGENERATION_REQUIRED`, `STALE_GENERATION`, `HISTORY_LIMIT`, `HISTORY_UNAVAILABLE`, `CONTEXT_CHANGED`. Owner-scoped conflicts may include `progress: { currentVersion, attemptNumber }`. The 24-successful-revision and 128 KiB BSON per-revision limits preserve complete history without eviction. An expired/stuck claim needs explicit retry after its 10-minute lease; no background job or automatic retry. External exactly-once execution and rate/spend quotas are not guaranteed. No public inference, status, apply or decision endpoint yet; manual tracking remains independent.

`GET /account/export/recommendations?cursor=...` uses the existing authenticated private account export contract, including the same date-independent ObjectId cursor, up to 20 occurrence entries per page (or existing approximate byte bound), and `nextCursor`. Exports successful current and superseded versions with their owner-private metadata/bindings; omits empty histories and claim credentials/state. Revocation does not remove the owner's export access. Confirmed account deletion removes this collection's owned records along with other fitness records.

### Phase 07 — Exercise-level recommendation decisions and linked outcomes (internal)

`recordRecommendationDecision(owner, historyId, input, checkIn?)` requires an active authenticated owner and an owned current recommendation. Input is exactly `{ version, expectedSequence, target, action }` plus optional `manualTargets` for override or `confirmEquipment: true` for numerical equipment-dependent acceptance. Target is `{ kind: "exercise", slotIndex, optionIndex }` or `{ kind: "cardio", cardioIndex }` using zero-based planned option coordinates. Action is accept/reject/override. For instance, a synthetic `{ action: "override", manualTargets: { reps: 10, sets: 2 } }` fragment records owner-selected intentions, not validated AI advice or actual work. Manual fields: optional finite exact load `{value, unit, basis, implementCount}`, reps, sets, restSeconds, durationSeconds, distanceKm, speedKmh, inclinePercent, resistance or assistanceLevel, subject to data bounds and existing tracking metadata validation. Omitted fields remain unspecified, not inherited AI values. No arbitrary notes, plan/session write or exercise identifier override.

Accept/override requires a fresh successful local check-in, matching current consent, exact current context fingerprint, same upcoming target and semantic revalidation. Accepting numerical load/assistance/resistance also requires explicit equipment confirmation, not a verification or guarantee of availability. Reject does not require renewed consent or passing a safety check, but must refer to the owned still-upcoming current version. No external inference and no symptom answers are stored. A stale version/expected sequence conflicts; refresh rather than blindly retry. Output: internal `{ decisionSequence, version, decision, decisions }` with effective selections per slot. Internal redacted errors: INVALID_DECISION, DECISION_NOT_FOUND, DECISION_CONFLICT, DECISION_LIMIT, DECISION_CONTEXT_CHANGED, EQUIPMENT_CONFIRMATION_REQUIRED, DECISION_UNAVAILABLE. One positive selection per slot or cardio routine; choosing another supersedes rather than deletes the prior selection. Rejecting a selected option removes that selection without reviving an older one. The decision is not an apply operation.

`getLinkedRecommendationOutcome(owner, sessionId)` returns null for an owned workout without an observed start link, otherwise a version-bound decision prefix and current actual session status/revision. Only completed or partial workout records provide actual working-set/cardio metrics. Match planned slot + actual slug + tracking mode + laterality; unmatched substitutions and distinct same-slug slots are not attributed to the wrong option. Cardio matches modality only (can match multiple planned options); actual corrections are reflected. Pending/cancelled/skipped outcomes have no performed metrics. No raw notes or fake adherence calculation. Local bindings and raw equipment identifiers must not be sent to the AI or exposed indiscriminately. The existing workout start path automatically attempts the optional local reference; no AI provider or target mutation, manual/freestyle/unscheduled tracking remains independent. The existing account export sections carry the new decision events and session link. Public generation/retrieval/decision/outcome HTTP routes are the next consolidated checkpoint.

## Phase 07 — Recommendation REST API

Authenticated, CSRF-protected, no-store JSON under `/api/v1/ai` (existing `/api/ai` alias). All identifiers are resolved under the authenticated account. Consent and check-in form endpoints remain unchanged. Historical reads are local and remain available after AI revocation; a historical result is **not** readiness or authorization to apply targets.

| Method/path | Input and result |
|---|---|
| POST /recommendations | Exact body `{checkIn, regeneration?: {expectedAttempt}}`; 201 new version or 200 exact-context reuse. Returns historyId, reused, currentVersion, attemptNumber and validated revision. Client cannot supply a model, prompt, context, owner or token cap. |
| GET /recommendations/current | Server-resolved upcoming target, history or null. History includes current version, attempt number/state (running, failed, succeeded, expired), current revision, decision sequence/events/effective decisions and fresh-check-in requirement. |
| GET /recommendations | Owner-only occurrence summaries, optional `limit` (default 20, max 30) and `before` ObjectId cursor; descending ID order, nextCursor or null. No complete revisions in list. |
| GET /recommendations/:historyId | Latest successful revision or explicit `?version=N`, plus sequence, that version's decision history and effective decisions. Empty pending occurrence returns null revision; nonexistent/foreign version or ID returns 404. |
| POST /recommendations/:historyId/decisions | Exact body `{decision: {version, expectedSequence, target, action, manualTargets?, confirmEquipment?}, checkIn?}`; 201 appended decision. Target exercise = kind/slotIndex/optionIndex; cardio = kind/cardioIndex. Accept/override require fresh check-in; rejection does not require AI consent. Numeric AI equipment targets require explicit confirmation as applicable. |
| GET /outcomes/:sessionId | Owner-only linked workout outcome or null when unlinked; includes the version, decision prefix, structured historical suggestions and actual recorded completed/partial working sets/cardio. Cardio match is modality-only. No inferred compliance. |

Saved response projections omit internal consent snapshot, context fingerprint and operational claim ID; owner-private evidence bindings remain for explaining provenance. A read never invokes Groq or refreshes safety. Reject extra/ambiguous query parameters and body keys. Use typed redacted errors: 400 invalid input, 403 consent/account restrictions, 404 foreign/missing ID, 409 conflicting/stale occurrence/attempt/decision, 422 unsafe readiness or budget/equipment constraints, 429 throttling (provider or application), 502 invalid vendor output/validation, 503 unavailable, 504 provider timeout. Conflict progress carries only version/attempt counters when available.

**Free-tier budget update:** use `whole-workout-budget-v2-free`, 4,096 completion tokens, low reasoning effort, fixed 81,920 estimated-input cap and 86,016 combined model-bound estimate (conservative byte proxy, not a provider quota). Keep all alternatives, do not truncate or retry. Large workouts and even smaller contexts may be rejected by organization TPM/TPD limits. Groq [rate limits](https://console.groq.com/docs/rate-limits) must be checked for the actual free account. Six generation HTTP requests/hour/account and sixty/day shared per monolith process (including cached/invalid generation requests); these are application guardrails, not a distributed token quota or billing guarantee. No paid fallback. Usage/latency are stored only when reported/validated; actual free-account billing/latency remain unverified.

## Phase 14 workout synchronization

Authenticated GET /api/v1/workouts/preview returns the scheduled day, exercise snapshot, localDate, timezone and plan fingerprint without starting a workout. The optional X-Workout-Owner request header must match the authenticated account. It never grants access.

Workout start and edit requests accept an optional sync object with owner, workout (24 lowercase hex characters), id (operation UUID), at (epoch milliseconds) and plan (scheduled starts only). Start requires mode and Idempotency-Key equal to the workout ID. Edits require the original version. The server validates event time, account and expected revision, and returns the current workout for a matching replay. Reusing the ID with different request content within that workout conflicts. Existing clients can omit sync. HTTP 401 locks access, 403 rejects foreign ownership, 400 reports invalid commands and 404 or 409 can require reconciliation.

See [offline synchronization](14-OFFLINE-SYNCHRONIZATION.md).

## Phase 15 activity

Authenticated /api/v1/activity routes use existing CSRF and no-store policies. Writes share a 30/minute owner limit in addition to API limits.

- GET /today returns today, timezone, start, end, goals and days (manual only). GET / accepts optional end=YYYY-MM-DD and returns the last 30 civil days through that date, newest first. Unrecorded days are omitted.
- PUT /manual/YYYY-MM-DD replaces one day from 1900 through today. Supply at least one integer field, steps (0–500000), distanceMeters (0–1000000), activeMinutes (0–1440). Omission clears a field. DELETE on the same path removes the manual day.
- PUT /goals replaces optional positive targets with the same upper limits. An empty object clears all. Writes return success. Invalid fields or dates return 400 and throttling returns 429.

## Phase 16

GET /api/v1/account/export/:section returns private JSON data.entries and data.nextCursor. Sections are profile (includes consent and activity goals), measurements, programs, exercises, workouts, recommendations, activity and coach (completed, unexpired results). Supply only the opaque cursor from the preceding page. Up to 20 entries per page with a soft 4 MiB boundary and 60 pages per account per minute. The download is not a point-in-time snapshot. No authentication material or workout retry receipts. Protect downloaded files.

Send only editable fields. Invalid owner, operator and profile keys return 400. DELETE /api/v1/account requires exactly {"confirmation":"DELETE"} and login within 15 minutes. Retry 409 after writes finish. Session idle limit seven days, absolute limit 30 days. Sync and export first. /ready returns 503 before readiness. Use X-Request-ID for support.
