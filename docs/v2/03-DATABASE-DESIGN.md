# GymTracker V2 — Database Architecture

## Implemented storage in Phase 02 (historical checkpoint)

The development backend uses eight Mongoose collections. The migration operates on `gymtracker_v2_dev`. The four private fitness collections carry an immutable `userId`. History, summaries, calendars and analytics query these records with the session owner. Embedded fields inherit their parent document's ownership.

| Collection | Stored data and declared indexes |
|---|---|
| `users` | `googleId` (unique, immutable), `name`, `email`, `normalizedEmail` (unique), `avatarUrl`, `role`, `status`, `emailVerifiedAt`, `lastLoginAt`. |
| `oauthtransactions` | Unique `stateHash`, `browserBindingHash`, `nonce`, `codeVerifier`, `expiresAt`. Single-use lookup and expiry TTL. |
| `authsessions` | `userId`, unique `tokenHash`, optional `userAgent` and `deviceName`, `lastSeenAt`, `expiresAt`, `revokedAt`. TTL on `expiresAt` and compound index on `(userId, revokedAt, expiresAt)`. |
| `profiles` | Unique `userId`; one partial or complete profile, including preferences and onboarding status. |
| `exercises` | Shared exercise library with a unique `slug`, name, primary and secondary muscles, equipment, exercise type, tracking type and alternative slugs. Read-only through the API. |
| `workoutplans` | One numbered day with `name`, `split`, `day`, `exercises`, optional `cardio` and `archived`. Unique `(userId, day)`. Archiving retains workout references. |
| `workoutsessions` | `workoutPlanId`, `split`, `day`, `status`, `startedAt`, optional `completedAt`, `planName`, `localDate`, `notes`, `skipReason`, and embedded exercises, sets and cardio. One active workout per user. |
| `bodymeasurements` | `date`, `weight`, optional circumference fields, `bodyFatPercentage` and `notes`. History index on `(userId ASC, date DESC)`. The latest measurement supplies current values to profile and onboarding views. |

**Workout session indexes.** A partial unique index on `userId` covers status `In Progress`. A second partial unique index on `(userId, localDate)` covers string dates with status `In Progress`, `Completed` or `Skipped`. History indexes cover `(userId ASC, startedAt DESC)` and `(userId ASC, status ASC, completedAt DESC)`.

**Profile and schedule.** Fields include `name`, `dateOfBirth`, `gender`, `height`, `fitnessGoals`, `targetWeight`, `targetWaist`, `lifestyle`, `activityLevel`, `trainingExperience`, `trainingStartedAt`, `trainingDaysPerWeek`, `availableEquipment`, `trainingPreferences`, `existingRoutine` and `previousStrength`. A partial profile persists between requests. `onboardingCompleted` defaults to false. Embedded `preferences` holds `timezone`, `units`, `restDays`, `defaultRestSeconds`, `preferredSplit`, `preferAiSplit` and `cardio`. New profiles default to Asia/Kolkata, metric display, three training days per week, 90 seconds' rest and no fixed rest day.

**Phase 07 additive profile field.** Optional embedded `previousStrengthEntries` stores one self-reported observation per visible exercise, at most 50, without generated subdocument IDs. Catalog tracking/equipment/type/per-side metadata is captured by the server when the owner saves an entry. No existing profile migration or new collection; no conversion of free-form `previousStrength`, fabricated workout sessions or changes to lifetime analytics. Replacing/clearing reports only updates the owner profile; export and account deletion retain their existing ownership boundary. If catalog metadata changes, the AI context omits an incompatible report until it is revised.


**Measurement units.** `weight` and `targetWeight` are kilograms, `height` is centimetres, and `targetWaist`, `waist`, `neck`, `hip`, `chest`, `shoulders`, `arms`, `thighs` and `calves` are inches. `bodyFatPercentage` is a percentage. Changing `preferences.units` records a display preference. Existing values and units were preserved during the ownership migration.

On 17 December 2026 all four existing workout plans were preserved and the four checked private collections had zero unowned records. Full validation of ownership relationships remains a release requirement. [Models](../../backend/src/models) · [Migration record](04-MIGRATION-STRATEGY.md)

## Phase 03 — Exercise library (backend)

The existing `exercises` collection remains shared and read-only through ordinary-user APIs. The additive catalog seed expands 101 existing definitions to 138; all original slugs and existing MongoDB IDs are preserved by upserting on slug. Legacy records remain readable before reseeding.

Both shared and custom exercises reuse the exercise fields: name, permanent slug, primary/secondary muscles, equipment, exercise type, category, movement pattern, difficulty, instruction steps, tracking type, alternative slugs, per-side capability/default and active status. Private exercises live in the separate `customexercises` collection with immutable `userId`, normalized name and `isArchived`. They have a unique slug, a partial unique index for active `(userId, normalizedName)`, and an owner/archive/name lookup index. Server startup explicitly creates the private indexes because automatic indexing is disabled.

Private slugs are `custom-<ObjectId>`, allocated by the server, never user-selected or rewritten when renamed. Keeping existing slug references avoids a workout-history migration; migrating all relationships to ObjectIds is deferred. New plan and workout lookups enforce ownership across both catalogs. Archiving excludes records from catalog results and new plan/extra-exercise selections, but owners can resolve them by slug for history and existing saved plans; those plans can still run until edited. Confirmed account deletion removes the owner's custom records.

Existing set fields are unchanged; optional `distance` (km) and `resistance` (equipment-specific numeric level) support the added tracking modes. New session exercise entries snapshot `exerciseName`, tracking type, slug and per-side configuration. Existing historical sets are not rewritten. The metadata supports later strength assessment and recommendation work, but no AI is implemented.

## Phase 04 — Workout program storage

This section supersedes the Phase 02 numbered-day storage and index definitions. The backend continues to use the existing `workoutplans` collection (both legacy and `WorkoutProgram` models address the same collection). Normal V2 program documents have `schemaVersion: 2` and no top-level numbered `day`.

| Structure | Fields / relationship |
|---|---|
| Workout program | Immutable `userId`, `name`, optional `description`, `source` (manual/template; AI reserved), optional `templateId`/`templateVersion`, embedded `days`, `schedule`, `isDraft`, `isArchived`, `version`, `schemaVersion`, optional immutable `legacyDayIds`, timestamps |
| Workout day | Stable embedded ObjectId, `name`, optional `split`, muscle groups, exercise slots, optional cardio routine |
| Exercise slot and option | Name, working sets, optional warmup sets, alternative exercise slugs, optional repetition/duration ranges, rest seconds, per-side flag, optional weight/distance/resistance targets |
| Schedule | `mode` (fixed-weekly/rotation/flexible-weekly), weekday-to-day ObjectId assignments (Sunday = 0), `advanceOnSkip`, `paused` |
| Profile | Optional nullable `activeWorkoutPlanId` pointing to an owned, published, non-archived program; timezone/rest days/training-days-per-week remain in the existing profile |
| Workout session | New optional `workoutDayId`, `planVersion`, `timezone`, `skipAction`, `advancesRotation`, `rescheduledTo`, and `planSnapshot` containing the day and exercise slugs/names/tracking types. New sets can have `isWarmup`. Freestyle sessions may omit `workoutPlanId`. |

Validation prevents duplicate embedded day IDs, invalid or duplicate fixed-weekly weekday assignments, and publishing an empty or unusable program. The existing profile training-days-per-week range is 1–7. Working sets plus warmup sets are limited to 30 per exercise slot. Exercise targets must match the catalog's tracking type. Existing archived exercise references are allowed in their original day on edit, but new programs cannot select archived exercises. Historical records predating snapshots remain readable using their original fields.

**Index migration:** `unique_user_legacy_workout_day` is a partial unique index on `{userId: 1, day: 1}`, restricted to numeric legacy `day` fields. `user_workout_programs` indexes `{userId: 1, updatedAt: -1}`. The old non-partial `unique_user_workout_day` is retired. Existing session indexes continue enforcing one in-progress session per user and one occupied training date per user. The program model uses version key `version` with optimistic concurrency; its indexes are created explicitly during migration.

The eleven shared workout templates are defined in code, not another collection. The development migration consolidated the four legacy day documents into one program; original IDs are stored in embedded days and `legacyDayIds` for historical lookup. The existing nine collections remain sufficient. [Migration details](04-MIGRATION-STRATEGY.md#phase-04--workout-program-migration) · [API contract](06-API-CONTRACTS.md#phase-04--workout-programs-and-scheduling).

<details>
<summary>Historical Phase 01 database design and future schema proposals</summary>

The following design record includes proposed field names, indexes and collections for later phases. Use the implemented Phase 02, Phase 03 and Phase 04 sections above for the current storage contract; later implemented sections supersede historical definitions.

## 1. Database Strategy

MongoDB Atlas remains the primary persistent database, with Mongoose as the ODM.

GymTracker will use shared collections with document-level user ownership.

Additional storage technologies will be introduced only when justified by functional or performance requirements.

## 2. Environment Isolation

| Environment | Database |
|---|---|
| V1 Production | GymTracker |
| V2 Development | gymtracker_v2_dev |
| Automated Testing | Temporary isolated database |
| V2 Staging | Separate database |
| V2 Production | Separate database |

V2 development must never modify the V1 production database.

## 3. Storage Technologies

| Technology | Responsibility | Adoption |
|---|---|---|
| MongoDB | Persistent application data | Existing |
| Mongoose | Schema validation and database access | Existing |
| MongoDB sessions | Authentication session storage | Phase 02 |
| Redis | Caching and distributed rate limiting | Conditional |
| BullMQ | Background job processing | Conditional |
| Atlas Vector Search | Semantic knowledge retrieval | RAG phase |
| IndexedDB | Offline workout storage | Offline phase |
| S3-compatible storage | Images, files and exports | Conditional |

MongoDB remains the authoritative source of application data.

## 4. Collection Strategy

| Collection | Ownership | Action |
|---|---|---|
| users | Private | Create |
| authsessions | Private | Hashed token, expiry TTL, revocation and device activity |
| oauthtransactions | Temporary | Single-use, expiring state, browser binding, nonce and PKCE verifier |
| profiles | Private | Modify |
| exercises | Shared | Reuse |
| customexercises | Private | Create later |
| workouttemplates | Shared | Create later |
| workoutplans | Private | Redesign |
| workoutsessions | Private | Modify |
| bodymeasurements | Private | Modify |
| personalrecords | Private | Derive initially |
| healthrecords | Private | Deferred |
| aiconversations | Private | Deferred |
| airecommendations | Private | Deferred |
| aiusage | Private | Deferred |
| fitnessknowledge | Shared | Deferred |
| feedback | Private | Deferred |
| auditlogs | Restricted | Before public launch |

User preferences will be embedded within profiles.

Exercise logs, sets and cardio records will remain embedded within workout sessions.

## 5. Database Relationships

```text
User
├── Profile                     1:1
│   └── Preferences             Embedded
├── Authentication Sessions     1:N
├── Custom Exercises            1:N
├── Workout Plans               1:N
│   ├── Workout Days            Embedded
│   └── Exercise Slots          Embedded
├── Workout Sessions            1:N
│   ├── Exercise Logs           Embedded
│   │   └── Sets                Embedded
│   └── Cardio                  Embedded
├── Body Measurements           1:N
├── Health Records              1:N
├── AI Conversations            1:N
├── AI Recommendations          1:N
├── AI Usage                    1:N
└── Feedback                    1:N

Shared Resources
├── Exercise Library
├── Workout Templates
└── Fitness Knowledge

Workout Template → Personal Workout Plan
Workout Plan → Workout Session
Exercise → Exercise Log
```

## 6. Common Schema Standards

Private domain documents must include:

- _id: ObjectId
- userId: ObjectId, required and immutable
- createdAt: Date
- updatedAt: Date
- schemaVersion: Number, where migration compatibility is required

Additional rules:

- Store timestamps in UTC.
- Store user timezones using IANA timezone identifiers.
- Phase 02 preserves V1 inputs: weight in kilograms, height in centimetres and circumferences in inches.
- The profile units preference controls future display formatting.
- Validate all client input.
- Use stable identifiers for nested workout records.
- Prevent unbounded embedded arrays.
- Verify ownership of referenced private resources.

## 7. Users

Purpose: Account identity and authentication.

| Field | Type | Requirements |
|---|---|---|
| name | String | Required |
| email | String | Required |
| normalizedEmail | String | Unique |
| googleId | String | Required, unique, immutable Google subject |
| role | Enum | user, admin |
| status | Enum | active, suspended, pendingDeletion |
| emailVerifiedAt | Date | Required |
| lastLoginAt | Date | Optional |

Indexes:

- Unique normalizedEmail.

Phase 02 adds a unique Google subject index. Each profile stores onboarding status and preferences. Each workout plan document represents one numbered day for one owner. Archiving a day preserves workout references. Workout exercises, sets and cardio inherit ownership from their session. Measurements retain their existing units and IDs.

Fitness and health information must not be stored in the authentication model.

## 8. Authentication Sessions

Purpose: Persistent and revocable authentication sessions.

| Field | Type |
|---|---|
| userId | ObjectId |
| tokenHash | String |
| lastSeenAt | Date |
| expiresAt | Date |
| revokedAt | Date |
| createdAt | Date |

Indexes:

- Unique tokenHash.
- userId.
- TTL index on expiresAt.

Raw session tokens must never be stored in the database.

Session expiration and revocation must be checked during authentication.

## 9. Profiles and User Preferences

Reuse the existing profiles collection.

| Field | Type |
|---|---|
| userId | ObjectId |
| dateOfBirth | Date |
| gender | String |
| heightCm | Number |
| fitnessGoals | String[] |
| targetWeightKg | Number |
| targetWaistCm | Number |
| experienceLevel | Enum |
| trainingDaysPerWeek | Number |
| trainingStartedAt | Date |
| activeWorkoutPlanId | ObjectId |
| onboardingCompleted | Boolean |
| preferences | Embedded object |

Embedded preferences:

- timezone: String
- restDays: Number[]
- weightUnit: Enum
- lengthUnit: Enum
- availableEquipment: String[]
- defaultRestSeconds: Number
- cardioEnabled: Boolean
- notificationsEnabled: Boolean

Indexes:

- Unique userId.

Each user may have only one profile.

Timezone, rest days and workout schedules must not be hardcoded globally.

## 10. Exercise Library

Reuse the existing exercises collection.

| Field | Type |
|---|---|
| name | String |
| slug | String |
| primaryMuscles | String[] |
| secondaryMuscles | String[] |
| equipment | Enum |
| exerciseType | Enum |
| trackingType | Enum |
| alternativeExerciseIds | ObjectId[] |
| instructions | String[] |
| difficulty | Enum |
| isActive | Boolean |

Indexes:

- Unique slug.
- Additional filter indexes based on measured query performance.

Shared exercises are managed by the platform.

Existing slug relationships will gradually transition to stable exercise IDs.

Referenced exercises should be archived rather than deleted.

## 11. Custom Exercises

Purpose: User-created private exercises.

| Field | Type |
|---|---|
| userId | ObjectId |
| name | String |
| normalizedName | String |
| primaryMuscles | String[] |
| secondaryMuscles | String[] |
| equipment | Enum |
| exerciseType | Enum |
| trackingType | Enum |
| instructions | String |
| isArchived | Boolean |

Indexes:

- userId + normalizedName.

Custom exercises must never appear in another user's accessible exercise library.

## 12. Workout Templates

Purpose: Reusable platform-managed workout programs.

| Field | Type |
|---|---|
| name | String |
| slug | String |
| description | String |
| goal | String |
| experienceLevel | Enum |
| days | Embedded array |
| version | Number |
| isPublished | Boolean |

Each workout day contains:

- Stable day ID.
- Name and sequence.
- Exercise slots.
- Exercise alternatives.
- Set, repetition and duration targets.
- Rest duration.
- Per-side tracking configuration.
- Optional cardio configuration.

Indexes:

- Unique slug + version.

Published template versions must be preserved.

## 13. Personal Workout Plans

Redesign the existing workoutplans collection.

| Field | Type |
|---|---|
| userId | ObjectId |
| name | String |
| goal | String |
| source | Enum: manual, template, ai |
| templateId | ObjectId |
| templateVersion | Number |
| days | Embedded array |
| version | Number |
| isArchived | Boolean |

Each plan represents a complete workout program rather than an individual workout day.

Exercise references contain:

- kind: shared or custom.
- exerciseId: ObjectId.

Indexes:

- userId + updatedAt.

The active plan is referenced by the user's profile.

Workout programs must support flexible training cycles rather than a fixed four-day limit.

## 14. Workout Sessions

Reuse and extend the existing workoutsessions collection.

| Field | Type |
|---|---|
| userId | ObjectId |
| workoutPlanId | ObjectId |
| workoutDayId | ObjectId |
| planVersion | Number |
| workoutName | String |
| planSnapshot | Embedded object |
| status | Enum |
| localDate | String |
| timezone | String |
| startedAt | Date |
| completedAt | Date |
| exercises | Embedded array |
| cardio | Embedded array |
| notes | String |
| skipReason | String |

Supported session statuses:

- In Progress
- Completed
- Skipped
- Cancelled

Ready, Rest Day and Automatically Skipped remain derived calendar statuses.

Embedded exercise logs contain:

- logId: ObjectId
- slotId: ObjectId
- exerciseRef: Object
- exerciseKey: String
- exerciseName: String
- trackingType: Enum
- perSide: Boolean
- sets: Array
- skipped: Boolean
- notes: String

Embedded sets contain:

- setId: ObjectId
- setNumber: Number
- weightKg: Number
- reps: Number
- durationSeconds: Number
- completed: Boolean

Embedded cardio records contain:

- cardioId: ObjectId
- type: Enum
- intensity: Enum
- durationSeconds: Number
- speed: Number
- incline: Number
- resistance: Number
- distance: Number
- notes: String

Existing optimistic concurrency must be preserved.

Historical workout snapshots must remain unchanged when exercises or workout plans are edited.

## 15. Body Measurements

Reuse and extend the existing bodymeasurements collection.

| Field | Type |
|---|---|
| userId | ObjectId |
| measuredAt | Date |
| weightKg | Number |
| waistCm | Number |
| neckCm | Number |
| hipCm | Number |
| chestCm | Number |
| shouldersCm | Number |
| armsCm | Number |
| thighsCm | Number |
| calvesCm | Number |
| bodyFatPercentage | Number |
| source | Enum: manual, imported |
| notes | String |

Indexes:

- userId + measuredAt + _id.

Existing measurement units must be verified before migration.

Multiple measurements per day are permitted.

## 16. Personal Records

Personal records will initially be calculated from completed workout sessions.

Supported metrics may include:

- Maximum weight.
- Maximum repetitions.
- Maximum duration.
- Estimated one-repetition maximum.
- Exercise volume.

A separate personalrecords collection will be introduced only when calculation performance requires it.

Materialized personal records must remain rebuildable from workout history.

## 17. Future Collections

| Collection | Proposed fields |
|---|---|
| healthrecords | userId, source, externalRecordId, metricType, value, unit, recordedAt |
| aiconversations | userId, title, messages, model, timestamps |
| airecommendations | userId, type, result, contextVersion, model, status |
| aiusage | userId, requestId, provider, model, inputTokens, outputTokens, cost, date |
| fitnessknowledge | source, title, content, embedding, version, reviewStatus |
| feedback | userId, category, message, rating, status |
| auditlogs | actorId, eventType, resourceType, resourceId, outcome, requestId, createdAt |

Future requirements:

- Deduplicate imported health records.
- Bound AI conversation document size.
- Validate AI-generated structured data.
- Index AI usage by user and date.
- Track knowledge sources and review status.
- Protect audit logs from unauthorized modification.
- Never store passwords, tokens or unnecessary sensitive information in logs.

These collections must not be created until their corresponding features are implemented.

## 18. Multi-User Data Isolation

Every private database operation must use the authenticated user's identity.

Incorrect:

```typescript
WorkoutSession.findById(sessionId);
```

Correct:

```typescript
WorkoutSession.findOne({
    _id: sessionId,
    userId: authenticatedUserId
});
```

Incorrect:

```typescript
BodyMeasurement.find();
```

Correct:

```typescript
BodyMeasurement.find({
    userId: authenticatedUserId
});
```

Ownership checks apply to:

- Reads, updates and deletions.
- Aggregation pipelines.
- Population and referenced resources.
- Background workers.
- Cached responses.
- Offline synchronization.
- AI context retrieval.
- Account exports and deletion.

Client-provided userId values must never determine ownership.

## 19. Indexing Strategy

| Collection | Index | Constraint |
|---|---|---|
| users | normalizedEmail | Unique |
| authsessions | tokenHash | Unique |
| authsessions | userId | Standard |
| authsessions | expiresAt | TTL |
| profiles | userId | Unique |
| exercises | slug | Unique |
| customexercises | userId, normalizedName | Standard |
| workouttemplates | slug, version | Unique |
| workoutplans | userId, updatedAt DESC | Standard |
| workoutsessions | userId, startedAt DESC, _id DESC | Standard |
| workoutsessions | userId, status, startedAt DESC, _id DESC | Standard |
| workoutsessions | userId, workoutPlanId, status, completedAt DESC | Standard |
| workoutsessions | userId | Partial unique for active sessions |
| bodymeasurements | userId, measuredAt DESC, _id DESC | Standard |

The existing global active-workout constraint will be replaced with a per-user constraint.

```typescript
workoutSessionSchema.index(
    { userId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            status: "In Progress"
        },
        name: "unique_active_workout_per_user"
    }
);
```

Concurrent start and skip requests must also enforce daily workout invariants through appropriate uniqueness constraints or transactional guards.

Additional indexes must be justified using actual query execution statistics.

## 20. Query and Performance Strategy

- Reuse a database connection pool.
- Use lean queries for read-only operations.
- Apply field projections.
- Use bounded pagination.
- Restrict analytics to relevant date ranges.
- Batch related resource lookups.
- Use aggregation pipelines for expensive summaries.
- Verify indexes using execution statistics.
- Use transactions only for multi-document consistency requirements.
- Preserve optimistic concurrency for workout updates.
- Use idempotency keys for retryable operations.

Offset pagination will be retained initially. Cursor pagination may be introduced for large collections.

## 21. Redis and Caching

Redis is deferred until a meaningful requirement exists.

Potential cache namespaces:

```text
gymtracker:v2:shared:exercises
gymtracker:v2:user:{userId}:dashboard
gymtracker:v2:user:{userId}:progress
gymtracker:v2:user:{userId}:history:{queryHash}
```

Use cache-aside with bounded TTLs.

Invalidate affected caches after successful database writes.

Active workout mutations should not rely on cached state.

## 22. Data Retention and Expected Growth

| Collection | Growth | Retention |
|---|---|---|
| users | One per account | Account lifetime |
| profiles | One per account | Account lifetime |
| authsessions | Multiple per account | Until expiration |
| exercises | Low | Archive when obsolete |
| customexercises | Low | User-controlled |
| workouttemplates | Low | Preserve published versions |
| workoutplans | Moderate | User-controlled |
| workoutsessions | High | User-controlled |
| bodymeasurements | Moderate | User-controlled |
| healthrecords | Very high | Metric-specific policy |
| aiconversations | High | User-controlled |
| airecommendations | Moderate | User-controlled |
| aiusage | High | Proposed 90-day detailed retention |
| fitnessknowledge | Moderate | Until superseded |
| feedback | Low | Proposed 12 months after resolution |
| auditlogs | Moderate to high | Proposed 90–365 days |

Retention periods for future collections require review before implementation.

Account deletion must remove owned records, revoke sessions, clear caches and remove associated external files.

## 23. Migration Requirements

- Preserve existing V1 records.
- Use isolated migration environments.
- Assign legacy records to a designated owner.
- Preserve historical session and measurement identifiers.
- Map existing workout day references to V2 plans.
- Verify existing measurement units.
- Introduce schema versioning.
- Implement idempotent migrations.
- Support read-only dry runs.
- Validate data integrity and ownership.
- Replace obsolete global indexes safely.
- Maintain verified backup and restoration procedures.

Detailed migration procedures are maintained in 04-MIGRATION-STRATEGY.md.

## 24. Database Scaling Strategy

Initial scaling will rely on:

- Efficient schema design.
- Compound indexes.
- Connection pooling.
- Bounded documents.
- Query optimization.
- Appropriate Atlas capacity.

Redis caching, derived analytics collections and independent workers will be introduced when justified.

Database sharding and additional database engines are not currently required.

## 25. Acceptance Criteria

- Every private record has a valid owner.
- Cross-user access is prevented.
- Shared exercise data remains accessible.
- Each user can independently maintain an active workout.
- Historical workout and measurement data remains accurate.
- Concurrent operations preserve consistency.
- Database queries use appropriate indexes.
- Migration scripts are safe and repeatable.
- Existing V1 production data remains untouched.

</details>

## Phase 05 — Workout session storage

The existing `workoutsessions` collection remains the storage boundary. Exercise logs and sets preserve their recorded order and carry server-generated `exerciseId` and `setId` where available. Planned positions use `plannedSlotIndex` and `plannedSetNumber`. The immutable Phase 04 snapshot holds prescribed targets and alternatives. Actual values, substitutions, set types, effort, notes and actual rest live in the session logs. Feedback is an optional embedded object. Corrections preserve terminal state, timestamps, performance identity and the plan snapshot. The latest 20 corrections retain the changed fields and their previous values.

The `unique_user_active_workout` index still covers running and paused sessions via `In Progress`. The replacement `unique_user_scheduled_date` index covers scheduled entries with an active, completed, partial or skipped status. Unscheduled and freestyle entries can share a training date. `unique_user_workout_start_request` makes keyed starts durable. Set creation keys and payload fingerprints are embedded, scoped to the session owner and excluded from API responses. Existing owner/time and owner/status indexes serve history. Additional history indexes can be evaluated with representative query measurements.

Compatibility fields include `completed`, `isWarmup` and positional selectors. Older records can lack exercise and set IDs, per-set timestamps, disposition, exertion, rest data or explicit load basis. The backend reads those records without a bulk backfill of optional values. Existing snapshot and exercise references also remain readable after archiving or plan switching.

The write paths retain the 30-set limit per exercise, cap new session exercises and cardio segments at 100 each, and allow 512 durable set creation receipts per session. Session saves enforce a 15 MiB document budget below MongoDB's limit. [Migration strategy](04-MIGRATION-STRATEGY.md#phase-05--workout-session-index-migration).

## Phase 06 — Analytics storage and measurements

No new collections. Sessions preserve optional primary and secondary muscle arrays on new exercise entries and plan metadata, an optional equipmentContextId and a corrected unpaused duration. New starts explicitly initialize pause time. Old records retain missing fields. Body entries require at least one supported numeric observation. Units remain kg for weight, cm for height and inches for circumferences. The private profile retains the last 512 prospective schedule snapshots, excluded from normal profile queries. Capture follows applicable program and preference changes. The latest applicable local-date snapshot supplies context. Pre-capture dates can be unknown. Source mutation and snapshot capture are separate writes, so interrupted writes and concurrent edits remain a limitation.

Run `npm run benchmark:analytics --prefix backend`. Disposable MongoDB, synthetic owner, five movements and three sets per movement per session. One in three workouts contains the target exercise. Local medians of three calls in milliseconds on 23 December 2026 before the optional index follow.

| Sessions | History page | Strength profile | 365-day workload |
|---:|---:|---:|---:|
| 0 | 3.0 | 3.0 | 8.7 |
| 20 | 4.3 | 3.5 | 19.7 |
| 250 | 8.6 | 12.1 | 99.1 |
| 1,000 | 10.8 | 34.2 | 161.1 |
| 3,000 | 20.6 | 93.3 | 172.1 |

At 3,000 sessions the candidate (userId ASC, exercises.exerciseSlug ASC, startedAt DESC, _id DESC) reduced documents and keys examined from 3,000 to 21 for a 20-row page with lookahead. Median page time was 5.6 ms. This supports one optional nonunique multikey index. Times are local observations, not a hosted latency guarantee. Aggregation budgets and explicit pagination avoid loading full history. Persisted summaries, duplicate AI datasets and additional indexes were deferred.


### Phase 07 — Versioned external AI consent

Embed optional `aiRecommendationConsent` on the existing `User` document (not Profile/Preferences): `revision` positive safe integer, `disclosureVersion` and server `grantedAt` (both nullable before first grant), and server `revokedAt` (null for a current grant). No default embedded document, extra index, new collection or migration. Omission means no consent. Version includes a fingerprint of the actual disclosure content and Groq model. A prior version, revocation, invalid record, missing or non-active account fails closed. Default user query projection excludes the record; the owner export opts in. The record is removed by existing account deletion; ordinary fitness records are unaffected by revocation.

Grant/revoke writes use the active account ID + previous revision predicate, without upserting an account. A first revoke records a tombstone and every revoke advances the revision, preventing a stale grant from overwriting a withdrawal. Latest grant and revocation metadata are retained in the record, not an unbounded historical audit trail. A newly accepted version replaces the previous grant metadata. The consent revision is independent of workout/program versions and is never sent to the model.

### Phase 07 — Optional planned equipment load progression declaration

An existing workout-program exercise option may carry `loadProgression` with an owner-declared equipment context ID, raw load unit, basis, implement count (null except per-dumbbell), available increment and maximum available raw reading. It is embedded in the existing option and shared day snapshot schema, not a new equipment catalogue or collection. The owning user edits it through the existing version-checked workout-program API. Omission/null leaves no declaration, and legacy/template plans without the field are unchanged; no migration or backfill. The snapshot preserves the declaration as a plan fact, but actual session equipment identity and performance must still be recorded independently. Never infer this setting from previous weight differences or copy it into actual logged sets.

Only pseudonymous equipment references and explicit numeric configuration are sent to the consented AI builder; raw equipment context IDs remain in the owner's plan/history. The declaration is availability information, not verified strength, medical clearance or an instruction to progress.

### Phase 07 — Durable AI recommendation history

New owner-private `airecommendationhistories` collection (model `AIRecommendationHistory`). Each bounded aggregate represents exactly one scheduled occurrence identified by immutable `userId / programId / dayId / scheduledDate`. A unique compound index enforces this identity; plan version is deliberately not part of the key. A separate `(userId, _id)` index supports private account export pagination. Server startup creates both indexes before listening; no migration/backfill or existing personal record rewrite is needed.

- `currentVersion`: 0 until the first successful recommendation, otherwise the last immutable successful revision number. `attemptNumber` increases on every generation claim, even if it fails. `attempt`: opaque server-generated claim ID, state (running/failed/succeeded), startedAt and expiresAt. The claim is excluded from ordinary queries and export. The 10-minute lease is not an automatic retry timer or a workout safety rule.
- `revisions[]`: append-only validated whole-workout results. Include the sequential version, attempt number, generatedAt, plan/context/prompt/schema/policy/budget and provider/model metadata, consent version/revision, exact context fingerprint, usage and latency, plus the full structured recommendation and selected local exercise/equipment/band/evidence source bindings (including known evidence session revisions). No raw check-in answers, full provider context, prompt or raw output. Only the latest revision is projected for generation orchestration. Prior revisions are read-only; later decision/outcome records must refer to a specific version without modifying it.
- The server rejects rather than evicts history at 24 successful revisions per occurrence or 128 KiB BSON per individual revision. This bounds the embedded revision payload to about 3 MiB plus envelope overhead, comfortably below MongoDB's 16 MiB limit. More revisions would require an explicit storage-design change. Failed attempts do not consume successful-version slots; the latest attempt marker and monotonic count are retained, not an unbounded error log.

Use majority-acknowledged native atomic writes, primary head reads and an owner/occurrence/attempt/current-version compare-and-set. A unique insert creates the first claim; explicit regeneration/retry claims the same document only using the last observed attempt number. Publication appends a revision and advances the sole current pointer in one update, fenced by the running claim and unexpired lease. Failure changes only a matching claim, and no update upserts or resurrects a deleted record. Expired claims may be replaced only on explicit retry, and old claims cannot publish or release the new one. Application locks prevent concurrent authorized claims, not exactly-once external provider execution across network uncertainty or process suspension.

Recommendation history is included in owner account export independently of AI consent, excludes empty failed/unfinished histories and operational claim fields, and is removed in the existing account deletion sweep. Revocation prevents new inference/reuse under the old revision without deleting past owner records. Account/consent and history are separate documents; repeated consent, target, context and current-version checks narrow but cannot eliminate cross-document races. A first empty claim racing deletion is cleaned up on detected inactive account, with a remaining crash-window orphan risk; no later publication upserts. Account cleanup and backup/restore should cover the new collection before release.

### Phase 07 — Exercise-level decisions and actual outcome linkage

Extend the existing AI history document with optional `decisionSequence` (absence = 0) and append-only `decisions[]`. Each event identifies the immutable recommendation version and exercise slot/alternative index or cardio option index, server timestamp and sequence, action (accept/reject/override), optional explicit equipment confirmation and validated owner-entered manual targets. A new accept/override selects one alternative for its slot (or one separate cardio option); rejecting it clears that selection without reviving an earlier one. Superseded decisions remain in the event history. Atomic owner/current-version/expected-sequence CAS prevents duplicate stale writes; no new index, collection or backfill. Cap the aggregate at 1,024 events, 1 KiB BSON each; reject rather than evict.

An optional immutable `WorkoutSession.aiRecommendationLink` stores only `{ historyId, version, decisionSequence }` at scheduled V2 workout start, derived from its exact owner/program/day/date/planVersion and the observed current revision and event prefix before start. Requires the revision's still-current consent; no link for freestyle/unscheduled, old sessions, changed plan, absent history or unavailable/revoked consent. Read-only best-effort lookup; a failure leaves manual tracking unchanged. It does not select an actual exercise, copy targets or change sets. No additional completion-time write or outcome collection. Read current completed/partial actual records through the session link, preserving correction revisions; match planned slot, performed slug, tracking type and laterality, with separate cardio modality-only matches. No compliance score or causal claim that the user followed AI. The event/consent/scheduled start reads are not one atomic multi-document snapshot, so a late concurrent decision may remain an unlinked historical event. Existing account export and deletion include the new optional fields; no existing record migration or automatic history deletion.

Phase 07 recommendation REST reads use the existing owner/occurrence unique index and owner/_id cursor index. Each version detail projects at most one revision and its bounded decision event array; list reads project summaries only. Historical AI context reads reuse the last five performed workout records, at most three linked sessions and four relevant rows per session; no new collection or outcome duplication. Existing optional consent, previous strength, planned progression and workout linkage fields need no backfill. Startup creates the new collection indexes; verify development startup after approval, with no destructive migration or personal-record rewrite.


## Phase 08 — Verified query efficiency; no schema migration

The existing optional `user_exercise_history` index from Phase 06 is modeled in the synthetic benchmark; it is nonunique on `{userId:1, "exercises.exerciseSlug":1, startedAt:-1, _id:-1}` with no data edits. At 3,000 synthetic sessions, the isolated benchmark examined 3,000 documents without it versus 21 for the same 20-row page plus lookahead with it. The 1,000-session mixed fixture also examined 21 keys/documents for 21 returned. Use the existing development-only migration preview if index verification is required; no duplicate/new index or automatic index change in Phase 08.

Use native owner-scoped indexes and cursor pagination for recommendation history, one revision per detail, immutable occurrence claim CAS, and token-hash/expiry plus active user checks for sessions. The existing write and uniqueness predicates are unchanged. The lifetime scan budget (10,000 matching sessions) is unchanged; the AI-only lifetime scan batch is 64, while general scan remains 32. All-time PR evidence, old records, IDs and ordering are unchanged; AI-only summary skips chart allocation and the bounded feedback read skips total count. No separate summaries, cache, duplicate collections or session migration; no connection pool settings changed without evidence of pool saturation.

See [performance verification](../../DEVELOPMENT_PROGRESS.md#phase-08--performance--infrastructure-optimization) for measurements and limitations.

## Phase 14 workout synchronization

WorkoutSession.receipts is an optional array of operation IDs and SHA-256 command signatures. The application appends each receipt in the same optimistic document save as the mutation. The existing _id, unique_user_active_workout, unique_user_scheduled_date and unique_user_workout_start_request indexes remain authoritative. Receipts have no TTL and last for the workout lifetime. They must never be pruned independently. Missing workout edits conflict. There is no supported per-workout hard delete and recreation workflow. A future hard-delete feature would need tombstones before allowing offline start replay. Account removal invalidates authentication. No backfill is required.

See [offline synchronization](14-OFFLINE-SYNCHRONIZATION.md).

## Phase 15 activity

dailyactivities has a unique compound index on userId ascending, localDate descending and source ascending. Only manual rows are accepted. Each stores its original timezone, optional integer steps, distanceMeters and activeMinutes, and timestamps. User.activityGoals is optional and excluded from ordinary queries. Account deletion removes both. No provider collection or raw samples. See [Phase 15](15-HEALTH-ACTIVITY-INTEGRATION.md) before first use.

## Phase 16 controls

The V2 server selects gymtracker_v2_prod only in production with the restricted SRV configuration. Development utilities remain pinned to gymtracker_v2_dev. Startup now explicitly creates Coach entry unique/owner/TTL, generation expiry and manual activity unique indexes with autoIndex off. Review existing duplicates and index definitions before rollout. No live migration performed. See [recovery and retention](16-PRODUCTION-SECURITY-PRIVACY.md).
