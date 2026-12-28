# GymTracker V2 — Architecture Decision Records

## 1. Purpose

Document important architectural decisions, their reasoning, alternatives and consequences to maintain consistency throughout GymTracker V2 development.

## 2. Decision Records

| ID | Decision | Status |
|---|---|---|
| ADR-001 | Modular monolith architecture | Accepted |
| ADR-002 | MongoDB and Mongoose | Accepted |
| ADR-003 | Document-level user ownership | Accepted |
| ADR-004 | MongoDB-backed authentication sessions | Accepted |
| ADR-005 | Embedded user preferences | Accepted |
| ADR-006 | Separate shared and custom exercises | Accepted |
| ADR-007 | Separate workout templates and personal plans | Accepted |
| ADR-008 | Embedded exercise logs and sets | Accepted |
| ADR-009 | Historical workout snapshots | Accepted |
| ADR-010 | One active workout per user | Accepted |
| ADR-011 | User-specific timezone and schedule | Accepted |
| ADR-012 | Deferred Redis adoption | Accepted |
| ADR-013 | Deferred BullMQ adoption | Accepted |
| ADR-014 | Atlas Vector Search for RAG | Accepted |
| ADR-015 | IndexedDB for offline synchronization | Accepted |
| ADR-016 | S3-compatible object storage | Accepted |
| ADR-017 | Versioned REST API | Accepted |
| ADR-018 | Isolated database migrations | Accepted |
| ADR-019 | Blue-green production migration | Accepted |
| ADR-020 | Server-controlled AI authorization | Accepted |
| ADR-021 | Derived personal records | Accepted |
| ADR-022 | Incremental codebase refactoring | Accepted |

## 3. Architectural Decisions

### ADR-001 — Modular Monolith

**Decision:** Maintain a single deployable backend with independent business modules.

**Reason:** Simplifies development, deployment, testing and database consistency.

**Alternative:** Microservices.

**Trade-off:** Modules share deployment and runtime resources.

### ADR-002 — MongoDB and Mongoose

**Decision:** Retain MongoDB as the primary database.

**Reason:** Existing compatibility, flexible schemas and support for embedded workout data.

**Alternative:** PostgreSQL or multiple database engines.

**Trade-off:** Relationships and resource integrity require explicit application-level enforcement.

### ADR-003 — Document-Level User Ownership

**Decision:** Use shared collections with immutable userId fields on private resources.

**Reason:** Efficient resource usage and simpler database management.

**Alternative:** Separate databases or collections per user.

**Trade-off:** Every private query requires explicit ownership enforcement.

### ADR-004 — MongoDB-Backed Sessions

**Decision:** Use opaque cookie sessions with hashed tokens stored in MongoDB.

**Reason:** Supports persistence, revocation and horizontal scaling without additional infrastructure.

**Alternative:** JWT authentication or Redis-backed sessions.

**Trade-off:** Authentication requires a database lookup.

**Phase 02 implementation.** Google-only OpenID Connect replaced the initial email/password proposal. Login matches the verified Google subject and creates the account on first use. Each device receives an opaque session backed by MongoDB. Users can revoke one session, other devices or all sessions. The single-owner PIN and signed cookie belong to V1.

### ADR-005 — Embedded User Preferences

**Decision:** Store preferences inside profile documents.

**Reason:** Preferences have a one-to-one relationship with profiles and are frequently accessed together.

**Alternative:** Separate userpreferences collection.

**Trade-off:** Profile documents contain multiple related responsibilities.

### ADR-006 — Shared and Custom Exercises

**Decision:** Maintain separate shared exercises and private customexercises collections.

**Reason:** Clear ownership boundaries and compatibility with existing exercise identifiers.

**Alternative:** One collection with visibility and ownership fields.

**Trade-off:** Combined exercise searches require queries across both collections.

### ADR-007 — Workout Templates and Personal Plans

**Decision:** Separate reusable templates from user-owned workout programs.

**Reason:** Users can customize plans without modifying shared templates.

**Alternative:** Directly reference shared templates during workouts.

**Trade-off:** Personal plans duplicate selected template information.

### ADR-008 — Embedded Exercise Logs

**Decision:** Embed exercise logs, sets and cardio within workout sessions.

**Reason:** Workout records are commonly accessed and modified together.

**Alternative:** Separate exercise log and set collections.

**Trade-off:** Large workout documents require bounded arrays and careful concurrency handling.

### ADR-009 — Historical Workout Snapshots

**Decision:** Preserve relevant exercise and plan information within historical sessions.

**Reason:** Changes to workout plans must not alter previous workout history.

**Alternative:** Resolve historical information from current plan references.

**Trade-off:** Additional storage and controlled data duplication.

### ADR-010 — One Active Workout Per User

**Decision:** Enforce a partial unique index on userId for active sessions.

**Reason:** Prevent duplicate active workouts during concurrent requests.

**Alternative:** Application-level existence checks alone.

**Trade-off:** Additional handling is required for duplicate-key conflicts and concurrent daily state transitions.

### ADR-011 — User-Specific Timezone and Schedule

**Decision:** Store timezone and training preferences per user.

**Reason:** Support different countries, rest days and workout schedules.

**Alternative:** Global timezone and fixed Sunday rest day.

**Trade-off:** Calendar calculations require additional timezone and schedule handling.

### ADR-012 — Deferred Redis

**Decision:** Introduce Redis only when caching or distributed rate limiting requires it.

**Reason:** Avoid unnecessary infrastructure dependencies and costs.

**Alternative:** Configure Redis immediately.

**Trade-off:** Initial application workloads depend primarily on MongoDB.

### ADR-013 — Deferred BullMQ

**Decision:** Introduce BullMQ when durable asynchronous workloads are required.

**Reason:** Current workout operations do not require a distributed job queue.

**Alternative:** Background processing infrastructure from the beginning.

**Trade-off:** Reliable asynchronous features require queue infrastructure before release.

### ADR-014 — Atlas Vector Search

**Decision:** Prefer MongoDB Atlas Vector Search for future fitness knowledge retrieval, subject to feasibility and cost evaluation.

**Reason:** Avoid introducing a separate vector database.

**Alternative:** Pinecone, Qdrant or another vector database.

**Trade-off:** Depends on Atlas capabilities, availability and pricing.

### ADR-015 — IndexedDB

**Decision:** Use IndexedDB for future offline workout synchronization.

**Reason:** Supports structured browser storage and pending mutation queues.

**Alternative:** localStorage.

**Trade-off:** Requires synchronization, conflict resolution and account isolation.

### ADR-016 — Object Storage

**Decision:** Use S3-compatible object storage when file uploads or large exports are required.

**Reason:** Keep large binary files outside ordinary MongoDB documents.

**Alternative:** MongoDB binary storage or local filesystem.

**Trade-off:** Requires external storage infrastructure and secure access management.

### ADR-017 — Versioned REST API

**Decision:** Use /api/v1 for the first multi-user API contract.

**Reason:** Provides predictable contracts and supports future breaking changes.

**Alternative:** Unversioned REST API or GraphQL.

**Trade-off:** API versions require maintenance and migration planning.

### ADR-018 — Isolated Database Migrations

**Decision:** Execute development migrations and rehearsals only against authorized isolated databases.

**Reason:** Protect existing production records.

**Alternative:** Direct production migration during development.

**Trade-off:** Requires additional migration verification and rehearsal environments.

### ADR-019 — Blue-Green Production Migration

**Decision:** Preserve V1 independently while preparing V2 with a separate production database.

**Reason:** Reduce release risk and maintain a recoverable V1 environment.

**Alternative:** In-place replacement of V1.

**Trade-off:** Requires temporary duplicate infrastructure and post-cutover data reconciliation.

### ADR-020 — Server-Controlled AI Authorization

**Decision:** Enforce AI data access through authenticated application services.

**Reason:** Prevent prompt injection and unauthorized access to private user information.

**Alternative:** Allow AI tools unrestricted database access.

**Trade-off:** Requires explicit tool contracts and authorization checks.

### ADR-021 — Derived Personal Records

**Decision:** Calculate personal records from completed workout sessions initially.

**Reason:** Avoid duplicated data and synchronization requirements.

**Alternative:** Maintain a separate personalrecords collection immediately.

**Trade-off:** Calculations may become expensive as workout history grows.

### ADR-022 — Incremental Refactoring

**Decision:** Transition existing code into feature-based modules gradually.

**Reason:** Preserve working functionality and reduce regression risk.

**Alternative:** Complete application rewrite.

**Trade-off:** Old and new folder structures may temporarily coexist.

## 4. Decision Review Policy

Architecture decisions may be revised when supported by:

- Functional requirements.
- Security findings.
- Performance measurements.
- Operational requirements.
- Infrastructure costs.
- Improved technical understanding.

Superseded decisions must remain documented with references to their replacements.

## 5. Decision status on 17 December 2026

Phase 02 implements the modular backend, document-level ownership, MongoDB sessions, embedded preferences and onboarding state, and the per-user active-workout index. A workout plan document represents a named, numbered day with exercise slots. Users can define their own split, timezone and rest days. Session exercises, sets and cardio inherit the parent workout owner. Historical measurements retain their original fields and units.

The isolated development ownership migration was applied. Custom exercises, shared workout templates, AI tools, external health integrations, queues and distributed caching remain future or conditional decisions. Production migration requires separate approval. [Development verification](../../DEVELOPMENT_PROGRESS.md#phase-02-backend-verification) · [Release requirements](05-SECURITY-REQUIREMENTS.md#public-release-requirements)

## 6. Decision status on 21 December 2026 — Phase 04

ADR-007 (templates and personal plans), ADR-009 (historical snapshots), and ADR-011 (user-specific timezone and schedule) are implemented for the development backend.

| Decision | Implementation and trade-off |
|---|---|
| Program storage | Retain `workoutplans` as a single collection and embed stable workout days. This avoids extra collections and preserves old IDs through `legacyDayIds`; older flat-plan reads are temporary compatibility paths. |
| Shared templates | Define eleven static templates in application code; copying creates user-owned editable programs. No dedicated template collection or AI generator is necessary now. |
| Scheduling | Resolve on demand using the active program, profile timezone/rest days, and recorded sessions. Pause, manual skip/reschedule and three schedule modes need no job queue. Missing-day attendance is inferred from current preferences. |
| History | Snapshot planned sessions with the plan version/day and exercise metadata. Existing sessions are kept unchanged; no rewriting historical links to current plan content. |
| Concurrency and migration | Use optimistic program versions, session uniqueness indexes and development-only transactional conversion. Index replacement occurs outside the transaction. Further cross-request lifecycle concurrency and real-backup restoration checks are release gates. |
| Compatibility | Preserve legacy read endpoints and retire legacy mutations with 410 after migration. Frontend program authoring and snapshot-aware display remain future integration work. |

Backend and frontend regression CI passed at `7bf3b50`. Preserve the modular monolith. Redis, BullMQ, vector search, MCP, AI orchestration, health-provider integration and new infrastructure remain deferred or conditional. [Phase 04 verification](../../DEVELOPMENT_PROGRESS.md#phase-04--workout-plans-and-flexible-splits).

## Phase 05 decision updates

- **Embedded writes and historical snapshots.** ADR-008 and ADR-009 apply to advanced sets, substitutions, feedback and bounded correction records. Session exercise and set IDs support edits after reordering. Plan targets are kept in the Phase 04 snapshot. Edits to actual metrics do not rewrite those targets.
- **Active and scheduled constraints.** ADR-010 governs both running and paused sessions. ADR-011 preserves the original local training date. The scheduled-date index permits extra sessions on one date while preventing duplicate scheduled occurrences. Full scheduled completion moves rotation and partial completion records attendance while leaving the same rotation day due.
- **Concurrent requests.** MongoDB's unique indexes and Mongoose optimistic concurrency govern start and mutation conflicts. Retried keyed starts and set creation resolve from stored records. Offline clients can use the existing revision and request-key contract when a future sync engine is introduced.
- **Rest and load.** The server stores the observations required to recover rest and normalize external load when its basis is known. The client runs the countdown. Original units, exercise equipment and equipment-specific readings stay available for later analysis. [API contract](06-API-CONTRACTS.md#phase-05--workout-tracking).

## Phase 06 — Derived progress and historical context

ADR-020 and ADR-021 remain in force. Derived records and strength profiles read current owner records, including completed working sets from partial sessions. Corrections take effect on the next read. Original workout dates, plan snapshots, units and set references remain authoritative. A bounded schedule history supplies future adherence evidence. Missing prior states stay unknown. Separate physical equipment context avoids comparing unrelated machine scales. A measured history index is optional. No event store, summary collection, provider integration, recommendation engine or client work was introduced. [Calculation and design limits](08-ANALYTICS.md)

## Phase 07 — AI provider and transport (27 December 2026)

Owner-approved decisions: Groq inference, the `openai/gpt-oss-120b` model, and the official `groq-sdk` for Node.js. Start with one provider and preserve the modular monolith.

- Keep provider-specific code in `backend/src/services/ai/groq.provider.ts` behind the small structured-generation contract in `provider.ts`. The adapter accepts server-prepared inputs and a schema; it must not query personal data, manage workout policy, or write database records.
- Request one non-streaming strict JSON Schema response. Parse completed object responses and expose token counts and measured request latency. Semantic schema validation, supporting evidence and workout-specific safety checks belong to the recommendation layer; parsed transport output is untrusted.
- The backend alone owns the API key. Configuration is optional and not read during application startup. Pin the Groq endpoint, reject redirects, disable SDK logging and automatic retries, use a 30-second transport timeout, suppress returned reasoning, and translate provider failures into redacted errors. Caller-controlled request budgets, retry policy and consent are still pending explicit design decisions.
- Test the actual SDK request/response handling with synthetic local fetch fixtures, never the live API at this checkpoint. Do not expose any recommendation route or send real fitness data until the consent, context, safety and recommendation layers are approved and implemented.

See [Groq structured outputs](https://console.groq.com/docs/structured-outputs), [model card](https://console.groq.com/docs/model/openai/gpt-oss-120b) and [data controls](https://console.groq.com/docs/your-data). No provider account settings, retention configuration or live API access have been verified.

### Phase 07 — Fixed recent context and lifetime summaries (owner-approved)

The internal `buildUpcomingWorkoutContext(owner)` service resolves the owner's scheduled upcoming program/day via the existing scheduler, and resolves only the exercises visible to that owner. Each distinct planned option is read once. Reuse Phase 06 history/strength analytics, separate cardio analytics for planned cardio routines, and recent workout feedback. Do not use an unrestricted tool, vector index, RAG pipeline, or AI-side database access.

- `fixed-recent-lifetime-v1`: five most recent eligible working-set sessions per exercise, up to six working sets per session, with explicit omission counts. Include up to three most recent equipment/tracking-compatible lifetime groups, true all-time session counts, first/latest observations, trends, completeness, selected lifetime PRs, and separate equipment, side and load-basis details. Older raw sets are not transmitted by this strategy. Lifetime scans retain the existing bounded 10,000-session limit and fail rather than silently make a truncated lifetime maximum.
- User goals, recognized equipment and training-experience labels, training frequency, rest preferences and the next plan targets are projected explicitly. Recent fatigue/energy/difficulty/discomfort and gaps in recorded training remain observations, not diagnoses. Bodyweight is read only where a planned bodyweight or calisthenics exercise makes it relevant. Raw workout/profile notes, custom exercise names, opaque equipment labels, explicit identifiers, and unrelated body measurements are not part of the provider-facing context. Free-form prior strength, routine, and preferences are represented by presence flags pending a user-approved structured or reviewed way to use them; do not treat text as verified performance or assume missing history establishes beginner status.
- Use request-local exercise and evidence references. The resolved program/day/version and record identifiers/revisions remain in a separate backend-only mapping. Never serialize the wrapper as the provider request. The future recommendation service must check consent, authorize again, validate supporting evidence, and recheck relevant context before saving or applying suggestions. Recent session evidence for legacy missing exercise IDs refers to the matching, eligible exercise occurrence; the feedback history list does not expose a revision.
- A provisional 20-slot, 40-option, 24-distinct-exercise, 8-cardio-option and 64 KiB UTF-8 payload guard rejects excess with a typed unavailable result instead of selecting an incomplete workout. The size guard is not a tokenizer or final model budget. The builder uses sequential distinct exercise retrieval with parallel recent/lifetime reads; end-to-end query latency and token budget must be evaluated before real inference. Inference, recommendation schema, consent, safety, cache/persistence and API routes remain separate pending steps. No migration is required.


### Phase 07 — Structured previous strength (owner-approved)

Add optional owner-scoped `previousStrengthEntries` to the existing profile/onboarding contract. Retain old free-form strength text for compatibility without parsing, transforming or forwarding it. An entry identifies a shared active exercise or an owned active private exercise, with typed metrics validated against that catalog entry, explicit original load units/basis where applicable, and an optional local performance date. Accept up to 50 unique exercises, replace the list on explicit writes, clear with an empty list, and preserve it when omitted. Record only server-derived catalog metadata and the self-reported source. No new collection, migration, provider call, or synthetic workout/history/record.

`fixed-recent-lifetime-v2` adds `selfReportedStrength` within relevant upcoming exercise data, explicitly unverified, with age when known and raw measurements (not normalized estimates). Keep it separate from recent actual and calculated lifetime evidence. Do not infer the current load, side-specific ability, equipment equivalence or a personal record from a report. Omit outdated/incompatible or invalid entries; preserve actual recorded evidence unchanged. Omit dates themselves, slugs, notes, private exercise names and identifying metadata from the provider-facing reading. Legacy free text remains a presence flag. Recommendation policy will decide how to prioritize verified observations, not the context builder.

### Phase 07 — Structured targets for every planned option (owner-approved)

A single workout-level response must contain exactly one recommendation for **each planned exercise option** and **each planned cardio alternative**, not one for each unique exercise, and never a recommendation to perform all alternatives together. Use request-local zero-based `slotIndex`, `optionIndex` and `exerciseRef` as a composite target; use `cardioIndex` plus type for separate cardio. The same exercise or cardio type can occur at more than one position. Version the context as `fixed-recent-lifetime-v3` to expose those explicit indexes. Keep the owner/program/day/version mapping local.

- `recommendation.schema.ts` supplies strict JSON Schema `gymtracker_workout_recommendation_v1`, output version `workout-targets-v1`, with TypeScript output types derived from that same schema. Every object property is required; unknown or inapplicable targets are explicitly null. No arbitrary JSON properties or executable actions. Groq supports strict structured output for the approved GPT-OSS model; see [Structured Outputs](https://console.groq.com/docs/structured-outputs). Transport tests use synthetic fetched responses, not live inference.
- Exact values use equal range endpoints. Loads use the original unit, explicit load basis and optional known implement count; reps, duration, distance, speed, pace, incline, resistance and assistance level use appropriately typed ranges. Sets and rest seconds may be single values or null. Use the slot's per-side convention; a single range is not separate left/right prescription. Equipment and band references, if supplied, must come from the exercise's projected context. No new arbitrary exercise or equipment identifier is accepted in structured targets.
- Each row has a primary recommendation action, short reason, up to six unique request-local evidence references, up to three data limitations, up to three safety notes, and (exercise rows) whether provisional self-reported strength was used. These are untrusted assertions, not proof. Global optional suggestions are advisory text only (up to three); they never edit a program. Text is bounded and control characters rejected locally. Null targets are legitimate, including a complete `no-target` row; absence of reliable evidence must not lead to invented numeric targets.
- `recommendation.validator.ts` independently checks JSON structure, count/uniqueness and exact workout target binding, tracking-mode applicability, basic finite/nonnegative/ordered range representation, explicit load basis compatibility, and references scoped to the corresponding exercise or cardio modality plus shared recent feedback. It returns rows in plan order. Global feedback references are contextual, not evidence of specific exercise performance; self-report usage must refer to an available compatible report. The validator does **not** determine whether a proposed increase is safe, compare loads across equipment, assess evidence sufficiency, prove a reason, check current plan/version revisions, sanitize user-visible generated text or authorize external processing. These remain separate gates before saving, displaying or applying output.
- Bound output to the existing context's 40 exercise options and eight cardio alternatives. Strict JSON Schema expresses shared types; enforce count/completeness, reference relationships and local bounds separately rather than relying on provider-specific schema extensions. A full-size synthetic validation test covers all 48 rows; live token budget, output length and latency feasibility remain unverified. A large or invalid response must never silently drop alternatives.


### Phase 07 — One-time versioned explicit AI consent and withdrawal (owner-approved)

- Default disabled; only the authenticated owner's explicit affirmative `PUT /ai/consent` with exact current disclosure version and optimistic consent-state revision may grant permission. `GET /ai/consent` presents disclosure and effective status. `DELETE /ai/consent` revokes, including before initial opt-in. No implicit enrollment through profile, onboarding, sign-in, workout activity or AI split preference; manual tracking remains independent.
- Disclosure names Groq and the approved `openai/gpt-oss-120b` model, the recommendation purpose, bounded categories of fitness context (including relevant future past recommendation outcomes), exclusions, risks, withdrawal consequences and [Groq's data controls](https://console.groq.com/docs/your-data). Do not claim zero retention or verified provider account settings. Version includes SHA-256 fingerprint of the exact local disclosure, so a model or disclosure change automatically requires renewal. Review remote provider terms before launch and bump the human-readable version prefix if material terms change without a local text change. This mechanism does not establish legal compliance or provider-side deletion.
- Store the latest consent record on the active User, hidden from ordinary user queries, with server timestamps and a monotonic revision. Revoke advances revision, invalidating stale grants including those initiated before first withdrawal. Atomic conditional writes use owner/account status and previous revision; never upsert; bounded retry on revoke CAS conflict, stale grant must refresh. Consent is included in owner profile export and removed with the account. No consent/event collection, migration or historical audit trail.
- `requireAIConsent` is a fail-closed fresh account-scoped check and returns a server-only version/revision/owner snapshot. For generation, acquire this before reading the AI context; `generateConsentedStructured` checks the exact snapshot immediately before constructing the approved Groq provider and again after it completes. Refuse to return results when consent changed or account became inactive. The future orchestrator must use this wrapper, recheck before persistence/display/apply and never send the snapshot or local-only context to Groq. No provider retry or user-data processing at this checkpoint. The check cannot recall an in-flight transmission or atomically lock the external network across account writes; withdrawal stops new authorized requests and discards returned stale results. No new recommendation route, frontend or production changes.


### Phase 07 — Required current pre-generation safety check-in (owner-approved)

- Obtain an explicit current check-in for each new AI generation request, independent of account consent and historical feedback. Authenticated consented `GET /ai/check-in` returns the versioned form and exact upcoming program/day/version/date via the same owner-scoped scheduler used by the context builder. The future generation endpoint takes the complete answers inline with the request; no separate stored questionnaire or health history collection, no UI yet.
- Require explicit fatigue, recovery and no/yes/unsure responses about current chest discomfort, unusual breathlessness, dizziness/faintness, significant pain/injury, and other concerning symptoms or feeling unwell. Block the entire AI call on a reported concern, uncertainty, high fatigue or poor recovery. High fatigue/poor recovery deferral is a provisional conservative product rule, not an established clinical threshold; no diagnosis, numerical progression or substitute exercise is produced by the gate. A past concern is not assumed resolved, a negative check-in is not medical clearance, and current readiness cannot predict the scheduled workout day's condition. General stop/medical-help messages are conservative and non-diagnostic; see [AHA warning signs during activity](https://www.heart.org/en/health-topics/cardiac-rehab/getting-physically-active/develop-a-physical-activity-plan-for-you) and [NHS chest pain guidance](https://www.nhs.uk/symptoms/chest-pain/). Manual workout logging remains independent.
- Run `prepareCheckedWorkoutContext` only for the authenticated owner. Check current versioned consent before local preparation; reject missing, invalid/uncertain/blocked answers and target mismatch before history/context queries. Compare the completed builder's target again; recheck consent. The receipt is in a server-only WeakMap keyed on the exact prepared context (not a client token), holds no check-in answers, and binds the owner, consent revision/version, exact target and original provider/local evidence projections. It expires five minutes from server receipt of answers (a processing window, not a medical rule) and may be consumed once. Re-resolve the target before and after inference; reject concurrent reuse, mutations of the prepared context, expired receipts and target changes. Recheck freshness synchronously after awaited consent reads. In-process lifetime only; a fresh generation request must supply fresh answers. No queue, persistent token, schema migration, new collection or provider-facing health fields.
- Tighten the existing `generateConsentedStructured` boundary: require a checked prepared context, accept only server prompt/schema/completion config, never accept a caller context string, serialize exclusively the authorized provider projection, consume before creating the approved Groq adapter, revalidate target and consent after inference, and discard outdated results. No provider retry or automatic fallback. There is still an unavoidable non-atomic interval between DB checks and external transmission; and a check-in relies on user self-report rather than clinical evaluation. Future recommendation orchestration must use this boundary and perform final evidence/semantic safety and current-context checks before returning, saving or applying recommendations.
- All current check-in answers, including fatigue/recovery, remain transient and local. Only existing builder context, previously disclosed to the user, is eligible for inference. No need to renew the existing external AI consent version for this checkpoint. If a future change sends a current readiness label/answer or materially changes external data categories, update the disclosure and version first. Historical feedback remains separately identified, and later prompt and output validation must respect it. No public inference endpoint, model request with real data, deployment or frontend changes.

### Phase 07 — Recorded comparable evidence and recommendation prompt (owner-approved evidence requirement)

- Version the server-owned prompt as `gymtracker-workout-prompt-v1` and semantic policy as `recorded-comparable-v1`. The prompt is separate from the authorized JSON context and uses the existing strict output schema for every planned option. `generateValidatedWorkoutRecommendation` calls the consented, single-use safety boundary, applies structural/plan binding and semantic validation, and returns only the validated result with model/provider, prompt/policy versions and usage/latency metadata. No client prompt, context, schema, fallback or automatic retry. The final trusted completion-token budget and public orchestration are still pending.
- Numerical load, assistance and resistance require a cited completed working set in the latest eligible compatible session of the bounded recent projection, within the existing analytics 90-day stale-history convention. Validate exercise identity, tracking mode, catalog equipment, plan side configuration, comparable normalization, equipment/band references, explicit unit and load basis, implement count, observed performance and actual raw readings; a lifetime PR, planned load, provisional report, feedback reference or absent/assumed unit alone never authorizes a numerical load. Separate physical assistance (normalized kg), added bodyweight (explicit kg), total, per-dumbbell and plate-per-side readings; require a known plate-loading configuration or explicit bilateral samples where applicable. Device-specific levels and physical assistance require matching context and an exact observed value; separate cardio resistance stays null because the modality summary lacks equipment identity. A zero observation is distinct from missing data.
- Interim conservative envelope pending the load-progression/increment decision: no increase-load action and no ordinary load range above the cited reading; maintain must include the reading, reduce-load must be lower. Paired reps/duration cannot exceed what was demonstrated by every sample in that same set. This validation is not a mathematical progression engine and does not generate a target. For other targets, constrain reps, sets, duration, distance, speed, pace and incline to the planned/cited recent bounds; cap rest at the existing 3600-second plan limit; reject incompatible speed/pace/distance/time combinations and action/metric mismatches. Recent recorded nonzero exercise-specific discomfort defers that option under this interim policy, even if current check-in passed. These are conservative application rules, not medical safety thresholds or clearance; the evidence window and projection omit some historical detail, and recorded values and plans can themselves be inaccurate.
- Keep model prose untrusted. Render explanations and limitations from accepted structured actions and evidence conditions; discard the raw model reasons, limitations, safety notes and optionalSuggestions rather than risk unvalidated advice or numerical-load instructions hidden in text. Optional suggestions remain in the contract but are empty in trusted results until a separately evaluated advisory-text policy exists. This is an interim decision; no model prose is persisted or displayed and no claim is made that server-rendered explanations reconstruct model reasoning.
- The new semantic errors (`INSUFFICIENT_EVIDENCE`, `UNSAFE_TARGET`) are redacted and reject the entire result. No plan/record mutation, data export, new provider-facing fields, live API calls, persistence or recommendation route. Current consent/disclosure remains unchanged. Before any future save/display/apply, revalidate consent, target and relevant source revisions. Progression safety/increments, token budgeting, live evaluation and advisory-text evaluation are release gates.

### Phase 07 — Evidence-backed AI load progression (owner-approved)

- Add optional per-planned-option `loadProgression` settings using the existing owner/version-scoped program write and embedded day/snapshot schema. Explicit equipment context ID, load basis, unit, declared regular increment, maximum available reading and per-dumbbell count only where applicable. These declarations are unverified availability, not strength records. No automatic inference of available plates/stack increments from past lifts, no global equipment list, no migration or default. Manual tracking and legacy plans without configuration remain valid. Do not silently prefill actual session equipment or performance from the declaration.
- Context `fixed-recent-lifetime-v4` projects only numeric configuration and a request-local equipment ref, only for the planned option and only if still compatible with catalogue metadata. The same equipment ref is used for recorded evidence; raw ID stays local. Explicitly add the availability data to the AI consent disclosure, which creates a new version and requires earlier users to renew consent. Plan updates have a new version and invalidate a previously checked target. Current check-in answers still stay local.
- Interim strict progression bounds: allow AI-selected exact one-step increases only when the owner-declared configured increment is known, that step lies within declared availability and <=10% above a positive repeated raw baseline. This is a rejection ceiling, not a formula for selecting a load or a clinically safe threshold. Require the latest three distinct matching complete training days within 30 days, last at most 14 days old, no gaps above 14 days, complete visible working-set projection, one matching exercise occurrence per session, precise unchanged unit/basis/implement/equipment/side configuration and same raw reading across all matching sets. Require a cited set on every day and actual completed reps/time at or above planned top effort, with observed RPE <=8 and/or RIR >=2 (both must satisfy when present; missing or invalid effort blocks). Restrict bilateral progressions to equal explicit paired readings, plate-loaded progressions to stable equipment weight; non-per-side added bodyweight uses explicit kg. No physical-assistance or machine/band resistance-level progression. Conservative evidence policy intentionally declines ambiguous or truncated histories.
- Do not increase companion rep/time or set targets above simultaneously demonstrated/plan limits, shorten rest below the applicable plan/observed value, or increase after recent elevated fatigue (>=4) or low energy (<=2) on existing 1–5 feedback scales within 14 days. Existing discomfort veto and required current safety check remain. Passing all checks is not a medical clearance; equipment availability and self-recorded data may be incorrect. The AI chooses whether to progress; backend only checks a proposed output, and never manufactures or auto-applies a load. Reject unsupported multi-step/rounded/out-of-availability increases, and prevent bypass using a different action label.
- Missing increment configuration, insufficient evidence or unsupported movement means preserve the existing maintain/reduce/no-target path. Fixed model/schema remain; prompt `gymtracker-workout-prompt-v2` and semantic policy `recorded-comparable-v2`. Raw model prose/optional suggestions remain withheld. Final token budget, orchestration, storage/deduplication, stale source revisions, user confirmation/apply-time availability and live evaluation remain gates. No public inference endpoint or deployment.

### Phase 07 — Fixed bounded single-request token budget (owner-approved)

- Use Groq SDK with `openai/gpt-oss-120b`, strict structured output, explicit medium reasoning effort, hidden reasoning not returned, no streaming, unchanged 30-second timeout and zero automatic retries. Published context/completion limits are 131,072/65,536 tokens ([model card](https://console.groq.com/docs/model/openai/gpt-oss-120b), [API reference](https://console.groq.com/docs/api-reference)). Adopt the fixed server policy `whole-workout-budget-v1`: estimated input <=81,920, completion <=16,384 and combined <=98,304, with 4,096 estimated input tokens reserved for overhead. These product limits are not exact tokenization, rate-limit or spend guarantees.
- Count the complete serialized SDK request using UTF-8 bytes as a deliberately conservative proxy for possible byte-level tokens plus overhead (see [Harmony format](https://developers.openai.com/cookbook/articles/openai-harmony)). Count the escaping, prompt, full schema, schema name and protocol settings rather than context length alone. Preserve the existing context limits. Reject rather than shorten a payload that cannot fit; no remote counting, split calls, context truncation, schema weakening, dropped options, second inference or fallback. The guarded recommendation boundary owns all request options and preflights before provider construction; the adapter also validates the exact body it sends. A failed budget check consumes the single-use receipt and cannot produce a recommendation.
- Keep estimated request metadata distinct from actual provider-reported usage; missing usage is unknown. Discard output if the provider reports a budget breach or returns a completion-limit finish reason. This cannot undo usage already incurred. Never return or log the model's raw response, raw request, or private input in error details.
- Prompt `gymtracker-workout-prompt-v3` encourages compact output while preserving the entire existing schema and every planned alternative. Semantic safety policy remains `recorded-comparable-v2`; this checkpoint changes no disclosure category, user consent fingerprint, persistence or public route. The maximum valid 48-option output is exercised with a synthetic SDK mock; actual completeness and latency within the cap need live evaluation.
- Do not confuse model context with account throughput. Published [Groq rate limits](https://console.groq.com/docs/rate-limits) vary by plan and account; the published free-plan rate for this model is much lower than the fixed application ceiling (8,000 TPM at review). Account-specific limits remain unverified. A single approved workout may still receive a rate-limit error. No paid tier, quota increase, live request, production provisioning or change to context-selection policy is authorized by this decision.

### Phase 07 — Durable versioned recommendations and atomic duplicate prevention (owner-approved)

- Store one bounded, owner-scoped MongoDB aggregate per scheduled occurrence, independent of plan version, with a unique occurrence index. Append immutable full successful recommendation revisions and change the single current-version pointer in the same atomic write. Preserve superseded results, exact versioned provenance and only selected evidence/exercise/equipment/band bindings. No raw model text, complete provider payload, raw check-in answers, consent answers or unrelated source histories in this new collection. Cap at 24 successful revisions per occurrence and 128 KiB BSON per revision; reject rather than evict. This is a conservative implementation limit, not an owner-specified quota. Decisions/outcomes are a separate upcoming concern.
- Use a server-only opaque claim, monotonic attempt counter, 10-minute lease and majority-acknowledged MongoDB CAS. A unique first insert or valid explicit regeneration acquires one claim before inference. One successful or failed competing write cannot cause an automatic second claim. Stale claim holders cannot publish or unlock the current holder. Explicit retry/regeneration must include a freshly checked upcoming workout and the last observed attempt counter, including failures; duplicate stale actions cannot initiate a new request. Ordinary repeat requests reuse the still-exact current result or fail closed with a conflict when active, changed, absent-after-failure, or expired; no inferred retry/overwrite. No exactly-once promise for an independently completed/unknown external request, nor automatic rate limiting/spend guarantee; public route abuse/rate limits remain pending.
- Fingerprint the authorized provider projection plus local target, mappings, raw local equipment/band identity and source revisions, consent version/revision and model/prompt/schema/policy/budget versions. Retain equipment and band reverse mappings only locally; opt the AI's internal recent feedback history read into the stored session revision, not the public history response. No external data category/consent fingerprint change. Rebuild the fixed bounded context after inference and on reuse; compare exactly, then recheck target, single-use check-in validity and current consent before publishing or returning; re-read the current pointer before responding. A cache hit is not safety clearance and still requires a fresh local check-in and semantic validation. This deliberately duplicates context reads, and a fully atomic multi-document snapshot is not provided. Source mutations not visible to the builder, and races between the last recheck and write/return, remain limitations; later decision/apply endpoints require fresh evidence availability and appropriate checks.
- Include successful history in the existing private account export and confirmed account deletion. Revoked/regranted consent invalidates reuse of older snapshots; history remains owner-exportable for audit. An external request already made cannot be recalled. Cross-document revocation/deletion cannot be atomic with publication; tag all revisions with consent version/revision, reject a known stale result, never upsert during publish, clean up a detected late empty creation after account loss; a crash during the first-claim/deletion interval could leave an empty orphan requiring reconciliation. No production migration, provider request, new dependency, frontend, public recommendation/decision endpoints or previous-recommendation context ingestion yet.

### Phase 07 — Exercise-level decisions and manual outcome linkage (owner-approved)

- Record append-only decisions in the existing bounded recommendation aggregate, not a new collection. Each event identifies version, slot/alternative or cardio option, action, sequence and time. Use atomic expected-sequence/current-version/owner CAS and majority acknowledgement; no auto replay or historical rewrite. Limit 1,024 events per occurrence and 1 KiB BSON/event. Preserve superseded/rejected options; one effective positive selection per slot or cardio routine. New recommendation versions do not inherit earlier decisions. Reject does not require passing check-in or renewing AI consent; accept and override require a fresh check-in, matching current consent, exact upcoming context digest and existing semantic validation. Confirm equipment for a numerical AI acceptance. A no-target selection can acknowledge the absence of a suggested target; manual values remain explicitly user-entered and are never promoted to validated model targets or historical performance. Reuse normal tracking validators and data bounds on transient values.
- Scope decisions to before scheduled workout start. Busy-equipment alternatives can still be selected during actual workout via existing exercise replacement/actual logging; do not retrospectively rewrite a decision prefix. A best-effort local lookup at scheduled start stores the observed immutable revision/decision-sequence link in the actual session if exact occurrence, plan version and consent match. It neither applies AI targets nor modifies the saved plan or default sets. No provider call, finish hook, second persistence collection or duplicated actual outcomes. This intentionally trades strict cross-document atomicity for a small native implementation that does not block workout tracking. A decision concurrently written after the start snapshot may be retained only as unlinked history. Revoked consent leaves historical export intact but prevents linking an old recommendation at a new start.
- Resolve future outcome reads using existing owner-scoped session data and the frozen decision prefix; use current corrected recorded working sets for completed/partial sessions, exact slot/slug/tracking/laterality bindings and cardio modality-only matching. No claims of adherence or guaranteed safety; values remain actual records, not advice. No raw notes or new external data categories. Historical decision/outcome projection for future recommendations, public route projection/throttling and live evaluation are pending. No new infrastructure, frontend, production deployment or migration.

### Phase 07 — Minimal REST, historical feedback and free-tier operation

- Expose only generation, current/list/version retrieval, exercise/cardio decisions and linked outcomes, reusing existing auth and ownership. Return one revision per detail and never operational claim tokens. Local read access after revocation does not confer readiness.
- Include prior structured targets, effective decisions and matched performed outcome summaries for up to three recent linked sessions/four relevant rows each. No old IDs, response prose, band/equipment refs or notes leave GymTracker; actual recorded working sets remain the only numerical-load evidence. Prompt `gymtracker-workout-prompt-v4`, context `fixed-recent-lifetime-v5`. The existing consent disclosure already covers these categories.
- Owner specified free Groq use. Reduce fixed completion cap from 16,384 to 4,096 and reasoning to low under `whole-workout-budget-v2-free`; retain input byte guard/single-request/all-option semantics. Process-local request guards (6/hour/account, 60/day/shared) count every generation request. These operational defaults are implementation choices, not Groq's precise quota, and will need revisiting only with actual measured demand. No retries, paid account change, batches or model substitution. Large contexts can exceed free TPM and fall back to manual.
- Add explicit synthetic-only CLI dry-run/live probes for beginner and recorded-history scenarios; live evaluation requires a locally configured free project key and deliberate invocation. No private data, DB connection or CI vendor calls.


### Phase 08 — Evidence-led performance and infrastructure

- Keep a single monolith, MongoDB-backed sessions and owner-scoped query/read/write boundaries. The synthetic load reveals growing analytics latency and repeated AI-context database/normalization work; do not infer production capacity from co-located short CI bursts.
- Reuse only the request-local profile snapshot and session-local normalization. No shared or persistent cache. Keep every recent/lifetime/linked historical evidence category, exact provider projection, semantic validation and pre/post-inference checks. Avoid generating unused chart rows/counts and unrelated detailed analytics for workload-only routes. Use an explicit bounded AI-only batch size of 64; continue to cap per-exercise lifetime scans.
- Defer Redis: native indexed recommendation reads and occurrence fencing remain correct; no measured need for a cache or distributed mutex. A persistent cache would require revision-aware invalidation for corrected workouts, programs, consent and account deletion, add network/cost/failure handling, and would not eliminate context freshness validation. Process-local rate limits are appropriate only to the current single-instance beta; for multiple instances or hard cross-restart quotas, evaluate durable Mongo counters first and Redis only after measured contention/coordination need and owner approval. Never move sessions just to use Redis.
- Defer BullMQ: the pinned Groq adapter is synchronous with a 30-second timeout, zero retries and durable deduplication; manual writes remain available when the provider fails. No demonstrated job backlog, scheduled work or long-running durable task requirement. A queue would introduce worker/state/retention and consent-at-execution complexity, and does not expand free quota. If future measurements show unacceptable timeouts or blocked requests, evaluate asynchronous generation with durable fences and explicit owner approval.
- Keep current 6 requests/owner/hour and 60 shared requests/day unchanged; reuse, duplicates and invalid attempts count, and a process restart resets application counters. A 60-admission/day ceiling is not a 60-user/day guarantee. Plan a small beta with quota monitoring and manual fallback; no paid billing, quota changes, extra services, frontend or production release.

## Phase 12 decision
Reuse TypeScript, Vitest, synthetic provider probes and the existing quota store. Keep proposal index validation shared between the server and [offline and live evaluation](12-AI-EVALS.md).
