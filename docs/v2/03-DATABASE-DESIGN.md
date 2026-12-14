# GymTracker V2 — Database Design

## 1. Primary Database

MongoDB with Mongoose ODM.

- Production database: `GymTracker`
- Development database: `gymtracker_v2_dev`
- Testing database: Temporary isolated MongoDB instance

## 2. Existing Collections

| Collection | Current purpose | V2 ownership |
|---|---|---|
| exercises | Exercise library | Shared |
| workoutplans | Workout plans | Shared templates and personal plans |
| workoutsessions | Workout history | User-specific |
| profiles | Personal information | User-specific |
| bodymeasurements | Body measurements | User-specific |

## 3. Proposed Collections

| Collection | Purpose |
|---|---|
| users | User accounts and authentication |
| authsessions | Session management |
| workouttemplates | Shared workout templates |
| userpreferences | Fitness goals and preferences |
| airecommendations | AI-generated recommendations |
| notifications | User notifications |
| auditlogs | Security and administrative events |

These collections are proposed and subject to feature-specific design reviews.

## 4. Data Ownership

Every private record must reference its owner through `userId`.

User-specific queries must enforce ownership at the backend level.

Shared exercise data must remain separate from private user records.

## 5. Indexing Strategy

- Unique normalized user email
- Compound indexes for user-specific queries
- Workout history indexed by user and date
- Body measurements indexed by user and date
- Maximum one active workout session per user
- TTL indexes for expiring authentication records, where applicable

## 6. Additional Storage Technologies

| Technology | Potential purpose | Status |
|---|---|---|
| MongoDB | Primary persistent storage | Active |
| Redis | Caching, rate limiting, temporary state | Proposed |
| Object storage | Profile images and progress photos | Proposed |
| Vector database | Semantic retrieval for AI | Deferred |

MongoDB remains the primary source of truth.

## 7. Database Security

- Separate production and development clusters
- Least-privilege database credentials
- Backend-enforced data ownership
- Input and schema validation
- Secure environment variables
- Backup and restoration verification
- No production personal data in development

## 8. Migration Requirements

- Preserve existing V1 records.
- Introduce user ownership through controlled migrations.
- Associate existing personal records with a designated owner account.
- Test migrations against isolated data.
- Verify document counts and relationships.
- Maintain a rollback strategy.

## 9. Pending Decisions

- Final user schema
- Authentication session storage
- Workout template relationships
- Redis adoption
- AI recommendation storage
- Data retention policies

Finalize schemas during their respective implementation phases.