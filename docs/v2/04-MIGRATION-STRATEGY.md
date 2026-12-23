# GymTracker V2 — Database Migration Strategy

## Phase 02 development migration (historical; before Phase 04 conversion)

The following procedure is retained as a historical pre-conversion record. Do not rerun `migrate:ownership` against converted Phase 04 data: it expects flat legacy plan relationships. Run commands from `backend`. Stop application writes and take a restorable V2 backup before applying. The connection and migration both check for `gymtracker_v2_dev`. The following commands use the configured V2 URI.

1. Run `npm run migrate:ownership` for a read-only count of owned and unowned records.
2. Verify the legacy owner's identity and records independently. Set LEGACY_OWNER_ID to their MongoDB account ID and LEGACY_GOOGLE_SUB to their verified Google subject. Rerun the preview to check ownership, uniqueness and workout-plan links. A matching email alone cannot establish legacy ownership.
3. Set MIGRATION_HOST to the verified V2 hostname (include the port if present in the URI). Run `npm run migrate:ownership -- --apply` only after verifying the owner. An empty database can initialize its indexes without a legacy owner.
4. Repeat the preview and confirm the original counts and zero unowned records. Restart the server after verifying indexes. Applying again preserves IDs. Investigate conflicts before retrying.

The migration updates unowned documents in place, preserves existing owners and builds replacement indexes before removing the legacy global day, split and active-workout indexes. The legacy profile keeps Sunday rest if it has no rest-day preference. New profiles default to no fixed rest day. The architecture sections below describe future migration phases.

## Development result, 17 December 2026

The MongoDB connection to `gymtracker_v2_dev` passed and the ownership migration applied successfully. The four existing workout plans were preserved. Unowned plans fell from four to zero. The checks found zero unowned records in `profiles`, `workoutplans`, `workoutsessions` and `bodymeasurements`.

The script checks that each projected owner exists, that sessions reference plans belonging to that owner, and that profile, workout-day and active-session uniqueness constraints hold. It repeats its checks after assignment, creates replacement indexes and checks for missing indexes before dropping the known obsolete global indexes. Full relationship validation across private data remains a public-release gate.

The development backup contained **107 documents across eight collections (8,266 bytes)**. A SHA-256 checksum was generated and the restore dry-run passed. An actual restore into an isolated database and validation of the restored data remain outstanding. Production migration requires separate approval.

<details>
<summary>Historical Phase 01 migration design and future production rollout</summary>

The proposed runner, execution modes and schema transformations below were design options. The implemented Phase 02 command is `migrate:ownership`, backed by `backend/src/migrations/ownership.ts`.

## 1. Objective

Migrate GymTracker from a single-user application to a multi-user platform without losing historical records or disrupting V1 production.

## 2. Environment Isolation

| Environment | Database | Migration permission |
|---|---|---|
| V1 Production | GymTracker | Prohibited |
| V2 Development | gymtracker_v2_dev | Authorized development migrations |
| Automated Testing | Temporary database | Allowed |
| Migration Rehearsal | Isolated restored database | Explicit approval required |
| V2 Production | Separate database | Release approval required |

Migration scripts must verify both the connected cluster and database name before performing writes.

## 3. Migration Principles

- Preserve historical records and document identifiers.
- Assign ownership to private resources.
- Keep shared resources independent of users.
- Use versioned and idempotent migration scripts.
- Support read-only dry-run execution.
- Never silently discard invalid records.
- Validate migrations before deployment.
- Maintain a tested rollback strategy.

## 4. Collection Migration Plan

| Existing collection | Migration action |
|---|---|
| exercises | Preserve shared exercise records |
| workoutplans | Convert legacy workout days into a complete program |
| workoutsessions | Add ownership, stable identifiers and historical snapshots |
| profiles | Add user ownership and embedded preferences |
| bodymeasurements | Add ownership and standardize verified measurement units |

New collections:

- users
- authsessions
- workouttemplates, during workout plan redesign
- Migration execution history

Future feature collections are excluded from the initial migration.

## 5. Legacy User Ownership

A designated legacy owner account must be created and verified.

All existing private records must be associated with that account using its immutable userId.

Shared exercises must not receive personal ownership.

Migration scripts must stop if unexpected ownership conflicts are detected.

The legacy account must never use hardcoded production credentials.

## 6. Schema Versioning

Versioned domain documents will use:

```typescript
schemaVersion: Number
```

Existing unversioned documents are treated as legacy records.

Documents are marked as version 2 only after all required transformations and validations succeed.

## 7. Migration Script Structure

```text
backend/src/migrations/
├── runner.ts
├── migrationGuard.ts
├── migration.types.ts
├── versions/
│   ├── 001-prepare-user-ownership.ts
│   ├── 002-migrate-profiles.ts
│   ├── 003-migrate-workout-plans.ts
│   ├── 004-migrate-workout-sessions.ts
│   ├── 005-migrate-measurements.ts
│   ├── 006-migrate-indexes.ts
│   └── 007-validate-data.ts
└── validators/
```

This structure is proposed and will be implemented during the migration phase.

## 8. Migration Execution Modes

| Mode | Responsibility |
|---|---|
| dry-run | Inspect records and report planned changes without writes |
| apply | Execute approved migrations |
| validate | Verify ownership, integrity and relationships |
| status | Report completed and pending migrations |

Proposed commands:

```bash
npm run migrate -- --dry-run
npm run migrate -- --apply
npm run migrate -- --validate
npm run migrate -- --status
```

These commands are not implemented yet.

## 9. Idempotency

Migration scripts must be safe to execute repeatedly.

Requirements:

- Deterministic record mapping.
- Conditional updates.
- Unique migration identifiers.
- Persistent execution history.
- Protection against simultaneous migration execution.
- Recovery from partially completed migrations.
- No duplicate documents or repeated unit conversions.

## 10. Workout Plan Migration

V1 stores each workout day as an independent workout plan.

V2 will store complete workout programs containing multiple days.

Migration must:

1. Preserve the original workout day information.
2. Create the corresponding shared template.
3. Create the legacy owner's personal workout program.
4. Map original workout plan IDs to stable workout day IDs.
5. Update historical session references.
6. Preserve exercise options, targets and cardio configurations.
7. Validate all mapped relationships.

Historical sessions must remain readable even after subsequent plan modifications.

## 11. Workout Session Migration

Each historical session must preserve:

- Original session ID.
- Workout date and timestamps.
- Workout status.
- Exercise history.
- Completed sets.
- Weights, repetitions and durations.
- Cardio records.
- Notes and skip reasons.

V2 will introduce:

- userId.
- Stable exercise log and set identifiers.
- Workout day reference.
- Historical workout snapshot.
- Timezone and local date.
- Schema version.

Missing historical information must be reported rather than fabricated.

## 12. Measurement Migration

Existing measurement units must be verified against frontend forms and calculation utilities.

V2 canonical units:

- Weight: kilograms.
- Length and circumference: centimetres.
- Duration: seconds.

Conversions must preserve numerical accuracy and must not execute twice.

Original values must remain recoverable through the verified backup.

## 13. Index Migration

The existing global active-workout constraint must be replaced with a per-user partial unique index.

Migration order:

1. Assign user ownership.
2. Validate ownership and detect duplicates.
3. Create required V2 indexes.
4. Verify the new constraints.
5. Remove obsolete global indexes from the isolated V2 target.
6. Execute concurrency and integrity tests.

Automatic destructive index synchronization against production is prohibited.

## 14. Backup and Restoration

Before migration:

- Create a database backup.
- Record collection names and document counts.
- Generate a SHA-256 checksum.
- Restore the backup into an isolated database.
- Compare restored records and relationships.
- Record restoration results.
- Verify that the V1 database remains unchanged.

Production backups must not be committed to GitHub.

## 15. Migration Validation

| Validation | Requirement |
|---|---|
| Document preservation | No unexplained record loss |
| User ownership | All private records have valid owners |
| Shared resources | Remain independent of users |
| Workout history | Preserved |
| Measurement values | Accurate |
| Relationships | Valid references |
| Indexes | Required constraints enforced |
| Idempotency | Repeated execution creates no duplicates |
| Authorization | Cross-user access prevented |
| Regression tests | All applicable tests pass |

Validation must compare actual record values and relationships, not only document counts.

## 16. Rollback Strategy

V1 production will remain independently recoverable.

The preferred production migration strategy uses a separate V2 production database.

Before cutover:

- Preserve the stable V1 Git checkpoint.
- Preserve a verified database backup.
- Prevent or reconcile concurrent V1 writes.
- Complete migration rehearsal.
- Validate V2 production data.

If rollback becomes necessary after V2 accepts new records, those records must be preserved and reconciled before switching back.

Restoring an older backup must not silently discard new user data.

## 17. Production Release Gates

Production migration requires:

- Completed authentication and data isolation.
- Verified backup restoration.
- Successful migration rehearsal.
- Passing regression and security tests.
- Confirmed production deployment configuration.
- Tested rollback procedure.
- Explicit owner approval.

</details>


## Phase 03 additive catalog upgrade

No relationship rewrite, collection drop or production migration is required. Take a verified V2 development backup before applying `npm run seed` from `backend` with the existing development-only connection. The command reuses the existing shared exercise slugs, enriching matching documents in place and inserting only missing entries. It is safe to rerun on the intended development database; it does not touch workout plans, session history or V1. Private exercise indexes are created at backend startup. Confirm the shared count is at least the 138 seed entries, preserve all pre-existing IDs, and verify both original and new exercise routes. On 18 December 2026 the developer took a 107-document, 8,441-byte backup of `gymtracker_v2_dev`, generated its SHA-256 digest, and completed a restore dry run. The seed then succeeded with 138 exercises (101 existing and 37 new); all 101 original IDs were preserved. Four workout plans and zero workout sessions remained unchanged in count. Backend startup created the custom exercise indexes and passed the ownership check. No actual isolated restoration rehearsal or field-by-field plan verification was performed; production migration remains separately gated.

## Phase 04 — Workout program migration

**21 December 2026 · Implemented and verified on `gymtracker_v2_dev` only.**

The migration command is `npm run migrate:workout-programs` from `backend`, backed by [workoutPrograms.ts](../../backend/src/migrations/workoutPrograms.ts). Without flags it performs a read-only preview. Apply mode requires the separately verified `MIGRATION_HOST`, the expected database name and a MongoDB replica set (the development database uses Atlas).

### Procedure

1. Shut down application processes that can write to development data. Confirm that no active workouts exist. Confirm the database and host separately; never use V1 production credentials.
2. Create a fresh, private, restorable archive of `gymtracker_v2_dev`, record its checksum and inspect a restore dry run. An actual isolated restore is still required for public release.
3. Run `npm run migrate:workout-programs` and review owner relationships, exercise references, legacy counts and the proposed conversion. The script rejects invalid owners, mixed legacy/V2 data for the same owner, invalid day numbers, unresolved references, groups exceeding seven legacy days and ambiguous active program pointers.
4. After approving the preview and verifying the backup, set `MIGRATION_HOST` to the verified host, then run `npm run migrate:workout-programs -- --apply`. Replacement indexes are created first; only the known obsolete `unique_user_workout_day` index is dropped if its definition matches.
5. The record conversion uses a transaction. Legacy documents are grouped by owner and archive status in numbered-day order. The first document ID becomes the program ID; every original day ID remains embedded in `days` and is recorded in `legacyDayIds`. Remaining source documents are removed in the same transaction, after replacement. Non-archived programs are activated; archived groups stay archived. Existing workout sessions are not rewritten.
6. Run the preview again; it should report zero remaining legacy days and zero further proposed conversions. Confirm migrated program contents, active profile pointers, unchanged historical sessions and the expected indexes; then restart the backend. If any count or relationship is unexpected, stop before allowing writes. Index writes occur outside the conversion transaction; a failed conversion requires review rather than blind retry or restoration over newer data.

The migration leaves legacy day names, exercises, cardio and ordered IDs in the embedded days, initializes rotation with no advancement on skipped days, and creates a draft profile with defaults if one does not exist. Explicit muscle-group selections are not inferred from legacy data. The root program timestamps are not a complete copy of each old day’s document-level metadata; the backup retains the source documents.

### Actual result

| Verification | Observed |
|---|---|
| Backup | `gymtracker_v2_pre_phase04_20261221_131920.archive.gz` — 14,541 bytes; 144 documents in 9 collections |
| Backup restore dry run | Passed (no records restored); checksum value not supplied in verification output |
| Initial preview | 4 legacy workout days, 1 active program to create, 0 archived programs, 0 existing programs, 0 workout sessions |
| Isolated replica-set test | Passed, including stable IDs, archived groups, owners, unchanged history and repeated apply |
| Apply | Completed successfully; old workout-day index replaced |
| Repeat preview | 0 legacy workout days, 0 proposed programs, 1 existing V2 program, 0 workout sessions |
| Server restart | Passed on port 3000 without migration readiness warning |
| Implementation CI | Backend and existing frontend regression workflows passed at `7bf3b50` |

The developer verified the migration output and startup. A live field-by-field comparison and actual restore of the backed-up database have not been independently recorded. Production migration remains separately gated. Never rerun the historical ownership migration on converted data. [Phase 04 verification](../../DEVELOPMENT_PROGRESS.md#phase-04--workout-plans-and-flexible-splits).

## Phase 05 — Workout session index migration

`npm run migrate:workout-sessions --prefix backend` previews the replacement of the daily attendance index. The script accepts only `gymtracker_v2_dev`. Apply mode additionally requires `MIGRATION_HOST` to match the independently verified development host. The MongoDB connection disables automatic index creation, so the V2 backend gates personal APIs on index readiness.

1. Verify the target database name and host using the development connection. Stop V2 writers and capture the current counts, existing indexes and session IDs. Keep the migration runbook and artifacts with the development workspace.
2. Take a private archive of the development database. Record its checksum and perform a test restore into an isolated development database before applying. For example, use these PowerShell commands from `GymTracker-v2` with a securely configured `MONGO_URI` and an approved private backup path.

   ```powershell
   $backup = "C:\PrivateBackups\gymtracker_v2_dev-pre-phase05.archive.gz"
   mongodump --uri $env:MONGO_URI --db gymtracker_v2_dev --archive=$backup --gzip
   Get-FileHash -Algorithm SHA256 $backup
   npm run migrate:workout-sessions --prefix backend
   ```

3. Check the preview's `sessionsToBackfill` and `replacesLegacyIndex`. Resolve duplicate date claims or malformed historical owners and dates before applying. Set `MIGRATION_HOST` to the host confirmed in step 1 and run the apply command.

   ```powershell
   $env:MIGRATION_HOST = "<verified development host>"
   npm run migrate:workout-sessions --prefix backend -- --apply
   npm run migrate:workout-sessions --prefix backend
   ```

4. The script installs the new indexes, copies existing scheduled-eligible `localDate` values into `scheduledDate` and then removes the known old training-date index. Review the second preview for zero further backfills and no old index. Compare counts, IDs, and original exercise, cardio, notes and snapshot payloads to the archive. Start the V2 backend, check readiness and verify a planned and unscheduled session on the same local date in a disposable test account.
5. For rollback, keep writers offline and preserve a copy of the current development database. Before new writes, restore the pre-change archive into an isolated database and verify it before redirecting the previous application. After new writes, preserve and reconcile them before rollback. Several records on one date can make the old unique index impossible to recreate. Avoid restoring over that history.

The isolated MongoDB integration tests passed preview, apply, repeat apply, history preservation and conflicting-date rejection. On 23 December 2026 the live development database passed all startup gates, returned a clean preview and passed the same-day smoke test. The original backup and isolated restore have not been independently verified. [Migration source](../../backend/src/migrations/workoutSessions.ts).

## Phase 06 — Optional exercise history index

No data conversion or historical backfill is required. The optional index is independent of startup readiness. A live **read-only** preview on 23 December 2026 reported needsCreation true. Isolated preview, apply, repeat apply, readiness and exact fixture preservation passed.

After merge approval and post-merge CI, verify the host and gymtracker_v2_dev, stop writers, create a private development backup and checksum, and capture baseline indexes, counts and private comparison digests. Keep the isolated restore rehearsal tracked. Follow the preceding backup procedure. Never use the V1 production database.

```powershell
npm run migrate:analytics --prefix backend
# Only after backup and independent MIGRATION_HOST verification
npm run migrate:analytics --prefix backend -- --apply
npm run migrate:analytics --prefix backend
```

The preview must then report needsCreation false. Compare the original IDs and payloads, restart V2, verify readiness and smoke-test with disposable records. On rollback, earlier code can ignore the index. If removal is necessary, obtain explicit approval and verify the exact newly created nonunique user_exercise_history index before removing it. Keep new measurements and correction fields intact. Earlier clients may require weight-bearing entries.
