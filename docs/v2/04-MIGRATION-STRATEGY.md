# GymTracker V2 — Migration Strategy

## 1. Objective

Upgrade GymTracker from a single-user application to a multi-user platform without losing existing production data or disrupting V1.

## 2. Version Isolation

- V1 remains on `main`.
- V2 development continues on `develop/v2`.
- Stable V1 checkpoint: `v1.0.0-pre-v2`.
- Production and development use separate MongoDB clusters.
- V2 development uses fresh seed data.

## 3. Migration Phases

1. Implement user authentication and authorization.
2. Introduce user ownership in private collections.
3. Update database schemas and indexes.
4. Update services, controllers and API queries.
5. Update frontend authentication and user-specific state.
6. Test migrations using isolated synthetic data.
7. Prepare a fresh production backup.
8. Migrate existing personal records to the designated owner account.
9. Verify data integrity and application functionality.
10. Deploy V2 after explicit approval.

## 4. Data Migration Rules

- Preserve existing document IDs and historical records.
- Keep shared exercises independent of individual users.
- Associate private records with the correct `userId`.
- Replace global active-workout constraints with per-user constraints.
- Make migration scripts idempotent.
- Support dry-run execution.
- Prevent unauthorized database targets.
- Never delete records automatically.

## 5. Validation Requirements

- Document counts match expected values.
- Existing workout history remains accessible.
- Body measurements remain unchanged.
- User ownership is correctly assigned.
- Database indexes are valid.
- Cross-user data access is prevented.
- Automated tests pass.

## 6. Rollback Strategy

- Maintain a verified pre-migration database backup.
- Preserve the stable V1 Git checkpoint.
- Define rollback procedures for both application code and database changes.
- Test rollback in an isolated environment.
- Prevent data loss from new V2 writes during rollback.

## 7. Production Release Requirements

- Verified database backup and restoration.
- Successful migration rehearsal.
- Passing security and regression tests.
- Confirmed production deployment configuration.
- Explicit release approval.

## 8. Current Status

- V1 checkpoint: Created
- Production backup: Created
- V2 environment isolation: Completed
- Migration implementation: Pending
- Production migration: Not authorized
- Detailed backup restoration results: Pending confirmation