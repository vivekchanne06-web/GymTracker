# GymTracker V2 — Database Migration Strategy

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

## 18. Current Status

| Task | Status |
|---|---|
| V1 checkpoint | Completed |
| Production backup | Reported completed |
| V2 environment isolation | Completed |
| Migration architecture | Documented |
| Detailed restoration evidence | Pending verification |
| Migration scripts | Not implemented |
| Migration rehearsal | Pending |
| Production migration | Not authorized |

No database migrations or destructive operations are performed during Phase 01.