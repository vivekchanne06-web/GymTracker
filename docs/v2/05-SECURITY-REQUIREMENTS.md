# GymTracker V2 — Security Architecture

## 1. Security Objectives

- Protect user identity and private fitness information.
- Prevent unauthorized access and cross-user data exposure.
- Maintain secure authentication sessions.
- Preserve V1 production data.
- Apply least-privilege access and privacy by design.

## 2. Authentication

Google authorization-code login uses S256 PKCE, a nonce and a short-lived transaction bound to an HttpOnly browser cookie. The callback consumes the transaction once, checks the Google ID token and verified email, and looks up the immutable Google subject. Google tokens are discarded after verification.

Each device receives a random 32-byte opaque cookie with a 30-day expiry, HttpOnly and SameSite=Lax. Production cookies require HTTPS. MongoDB stores the SHA-256 hash and a TTL index. Each request checks expiry, revocation and active account status. A successful callback replaces the prior browser session. Client account IDs have no authority.

Keep the frontend and API on the same site. CORS permits credentialed requests from configured frontend origins. Every unsafe API method requires an exact trusted Origin. Process-local limiters cover sign-in, callback, session, logout and general API traffic.

## 3. Authorization

Every authenticated request must receive a server-controlled identity:

```typescript
interface AuthContext {
    userId: string;
    sessionId: string;
    expiresAt: Date;
    role: "user" | "admin";
}
```

Authentication verifies identity.

Authorization determines which resources and operations the authenticated user can access.

Both checks are mandatory for private resources.

## 4. Resource Ownership

Incorrect:

```typescript
await WorkoutSession.findById(sessionId);
```

Correct:

```typescript
await WorkoutSession.findOne({
    _id: sessionId,
    userId: auth.userId
});
```

Requirements:

- Assign ownership using authenticated userId.
- Reject client-controlled ownership fields.
- Scope reads, writes, deletions and aggregations.
- Verify ownership of referenced resources.
- Return 404 for inaccessible private resources.
- Prevent unauthorized ownership transfers.
- Restrict administrative access through dedicated authorization policies.

## 5. Target resource access matrix

This policy includes future resources and administrative powers. Phase 02 exposes the exercise library for authenticated reads and uses the authenticated owner for private operations.

| Resource | Owner | Other users | Administrator |
|---|---|---|---|
| Shared exercises | Read | Read | Manage |
| Published templates | Read | Read | Manage |
| User profile | Manage | Denied | Restricted |
| Custom exercises | Manage | Denied | Restricted |
| Personal workout plans | Manage | Denied | Restricted |
| Workout sessions | Manage | Denied | Restricted |
| Body measurements | Manage | Denied | Restricted |
| Health records | Manage | Denied | Restricted |
| AI conversations | Manage | Denied | Restricted |
| Audit logs | Denied | Denied | Authorized access |

Administrative access to private information must require an explicit permission and legitimate operational purpose.

## 6. API security requirements

- Validate request bodies, parameters and query strings.
- Use field allowlists to prevent mass assignment.
- Reject malicious MongoDB operators.
- Prevent NoSQL injection.
- Configure secure HTTP headers.
- Restrict CORS origins.
- Protect state-changing requests against CSRF.
- Apply endpoint-specific rate limits.
- Enforce request size limits.
- Use centralized error handling.
- Prevent stack traces from appearing in production responses.
- Require HTTPS in production.
- Use request identifiers for troubleshooting.

## 7. Rate Limiting

Rate limiting must protect:

- Login.
- Registration.
- Google authorization and callback requests.
- AI requests.
- Data exports.
- Resource-intensive endpoints.

Process-local rate limiting is insufficient for horizontally scaled public deployments.

Use a shared enforcement mechanism before public launch. Redis may be introduced when justified.

## 8. Database Security

- Separate V1, V2, staging and testing databases.
- Use least-privilege database credentials.
- Restrict database network access.
- Use encrypted database connections.
- Validate schemas and resource ownership.
- Enforce unique and compound indexes.
- Disable uncontrolled production index synchronization.
- Verify database targets before migrations.
- Maintain encrypted backups.
- Verify backup restoration.

V2 development must never access the V1 production database.

## 9. Secrets Management

- Store credentials in environment variables or managed secret storage.
- Maintain placeholder-only environment examples.
- Use independent secrets for each environment.
- Never commit environment files.
- Rotate exposed credentials.
- Redact secrets from application logs.
- Restrict access to deployment credentials.

## 10. Frontend Security

- Never expose server secrets in frontend builds.
- Prevent cross-site scripting.
- Validate and safely render user-generated content.
- Clear private state during logout.
- Reset account-specific data during account switching.
- Handle expired authentication sessions.
- Prevent unauthorized cached data access.

## 11. Cache Isolation

Shared cache namespace:

```text
gymtracker:v2:shared:exercises
```

Private cache namespace:

```text
gymtracker:v2:user:{userId}:dashboard
gymtracker:v2:user:{userId}:progress
```

Private cache access requires authenticated ownership.

Invalidate affected cache entries after successful database writes.

Remove user-specific caches during account deletion.

## 12. Offline Security

- Isolate IndexedDB records by authenticated account.
- Namespace workout drafts and rest timers by userId.
- Prevent cross-account mutation synchronization.
- Revalidate authentication before uploading queued mutations.
- Use idempotency keys and revision checks.
- Warn users before discarding unsynchronized records.
- Clear private local data on logout or securely isolate it.
- Never cache private API responses through the service worker.

Browser storage must not be treated as a secure vault.

## 13. AI Security

- Restrict AI context to authenticated user records.
- Prevent prompt injection from bypassing authorization.
- Never provide unrestricted database access to AI providers.
- Validate structured AI outputs.
- Minimize personal information sent to external providers.
- Apply usage limits and cost controls.
- Require confirmation before applying AI-generated changes.
- Evaluate recommendation safety and reliability.
- Prevent AI recommendations from being presented as medical diagnoses.

Authorization must be enforced by application services, independently of the AI model.

## 14. Health Data Security

- Obtain explicit user consent.
- Collect only necessary health information.
- Encrypt sensitive integration credentials.
- Restrict provider permissions.
- Support consent withdrawal.
- Allow users to disconnect health integrations.
- Enforce user-specific ownership.
- Require appropriate consent for AI personalization.
- Review privacy and regulatory requirements before public release.

## 15. Account export (deferred)

Users must be able to export their own application data.

Exports must exclude:

- Password hashes.
- Session tokens.
- Internal credentials.
- Other users' information.
- Restricted security logs.

Export files must have restricted access and limited availability.

## 16. Account Deletion

The authenticated `DELETE /api/v1/account` handler requires a trusted write origin, `{"confirmation":"DELETE"}`, and a session created within the last 15 minutes. It derives the target account from the session. The service marks the user `pendingDeletion`, removes their authentication sessions, workouts, plans, measurements and profile, then removes their account. A verified Google callback for that subject can resume interrupted cleanup.

A pending account fails subsequent session validation. Cleanup uses sequential database operations. Requests that passed authentication before deletion began need a concurrency and in-flight write safety review. Independent deletion-route authorization verification remains open, including both mounted private API prefixes, recent-session enforcement and owner-only effects.

## 17. Audit Logging

Security events to record:

- Successful and failed authentication.
- Session revocation.
- Account suspension.
- Administrative actions.
- Suspicious access attempts.
- Account export and deletion.
- Database migration execution.

Audit logs must exclude passwords, session tokens, unnecessary health information and sensitive request payloads.

## 18. Security Testing

| Test | Expected result |
|---|---|
| Unauthenticated private request | Rejected |
| User A reads User B's workout | Rejected |
| User A modifies User B's measurement | Rejected |
| User A references User B's custom exercise | Rejected |
| Client supplies another userId | Rejected or safely ignored |
| Expired session | Rejected |
| Revoked session | Rejected |
| Invalid CSRF request | Rejected |
| Excessive login attempts | Rate limited |
| NoSQL injection attempt | Rejected |
| Unauthorized admin operation | Rejected |
| Concurrent active workout creation | Maximum one per user |
| Cross-account cache access | Prevented |
| Cross-account offline synchronization | Prevented |
| Unauthorized AI tool access | Rejected |

Cross-user tests must use at least two independent user accounts.

## Phase 04 — Workout program security

All program and scheduling routes run behind the authenticated API router, with existing origin-based CSRF checks for mutations. Program CRUD and lifecycle operations scope reads and writes to the server-derived user ID; a different user's program returns 404. Shared/private exercise targets are validated against catalog tracking types and ownership. Client-supplied owner, source and template provenance are not trusted as authority.

Program edits and schedule updates require a numeric current version and use optimistic concurrency. Stale versions return 409. Activation/deactivation and archiving check active-workout constraints; the session indexes prevent duplicate in-progress sessions and occupied local training dates. Planned sessions retain snapshots, so later plan edits do not modify previous workout records. Cross-request races between lifecycle checks and concurrent session starts still require a focused release review; the checks are not an atomic transaction across all lifecycle operations.

Development migration verifies database and host, validates relationships, requires a pre-apply backup and stopped writes, and converts records transactionally. The startup guard prevents personal API use until ownership and program index readiness are satisfied. Legacy mutation endpoints return 410 after cutover.

Integration tests verify unauthorized requests, cross-user program and exercise access, stale edits, active-workout lifecycle conflicts, reschedules and preserved history. The isolated migration test verifies owner isolation, archived days and stable historical IDs. Both implementation CI workflows passed at `7bf3b50`; passing tests are not a complete production security audit.

## Public release requirements

Phases 02–04 are verified within their development scope. V2 is not ready for public deployment.

| Outstanding work | Release evidence needed |
|---|---|
| Account deletion concurrency | Show that simultaneous requests, already-authorized writes and interrupted cleanup cannot leave private records behind. |
| Deletion-route authorization | Verify the authenticated owner, recent session, trusted origin and confirmation on each mounted deletion route. |
| Ownership relationships and workout lifecycle concurrency | Validate owner references and cross-collection links, including embedded legacy day aliases, profile active-program pointers, freestyle sessions and races between activation/archive and start/skip. |
| Backup restoration | Perform an actual restore into an isolated database and verify counts, links and ownership. The recorded dry-run passed. |
| Rate limiting | Verify shared enforcement across application instances. Current limiters are process-local. |
| Export and retention | Deliver owner-only account export and define retention, including deletion and backup handling. |
| V2 frontend | Integrate Google sign-in, callback handling, session expiry, logout and resumable onboarding. |
| Production authentication and transport | Verify the production Google client and callback, allowed origins, HTTPS and Secure cookie behavior end to end. |

Live Google registration and login passed in development on 17 December 2026. Phase 04 development migration, 676 local backend tests and implementation CI passed on 21 December 2026. Phase 04 merge, frontend integration and public deployment remain pending. [Phase 04 verification](../../DEVELOPMENT_PROGRESS.md#phase-04--workout-plans-and-flexible-splits)

## Phase 05 — Workout write boundaries

Both workout route prefixes derive the owner from the authenticated device session. Lookup includes that owner before resolving a session, exercise, set, correction or request key. Unplanned substitutions use the visible catalog or the caller's private exercises. A previously saved alternative can use the owner's immutable program snapshot. Historical filters always retain the session owner constraint.

A workout revision guards writes across devices. Stale versions return HTTP 409. Keyed starts and set additions record request identity before a successful write becomes visible. An identical retry returns the current representation, including after a set is deleted. Reuse with different inputs returns HTTP 409. Request keys and fingerprints stay out of responses. Clients using numeric positional references should send the current revision when editing after a reorder.

Feedback and notes are private workout data. Feedback accepts bounded ratings and user-reported discomfort linked to an actual exercise. Historical corrections are limited to logged data and notes. Session ownership, terminal state, attendance dates, original snapshots and completion times remain fixed. [API contract](06-API-CONTRACTS.md#phase-05--workout-tracking).

## Phase 06 — Private analytics

Both mounted API prefixes require a valid owner session, migration readiness, no-store caching and existing rate limits. Mutations require the trusted origin. Client owner parameters cannot establish identity. Filters and cursor positions are reapplied within the authenticated scope. Private catalog resolution includes an owner constraint even for archived entries. Analytics scans omit private notes, discomfort, receipts and snapshots where detail is unnecessary. Detailed history, current feedback and exports are private. Never log payloads.

Owner-only fitness export selects profile and account details, programs, measurements, private exercises or workout pages. Exclude OAuth records, authentication sessions and retry secrets. Existing deletion removes all source documents including embedded schedule snapshots. There are no persisted derived records to purge. Snapshot capture and deletion concurrency, retention, isolated restoration and shared limiter enforcement still require public release review. The preferAiSplit setting grants no data-sharing consent. Any future external access must be separately opted into and revocable.

### Phase 07 implementation controls

- All recommendation REST routes inherit session authentication, trusted-origin CSRF, no-store and API rate limits. Owner filters are explicit at occurrence, version, decision and workout-session boundaries; private IDs and free text never enter the provider context.
- Only new explicitly consented, locally checked and bounded single-request inference uses the pinned Groq URL/model; no SDK retry, redirect or request/response logging. Vendor errors and untrusted reasons are redacted/replaced; stored earlier decisions/targets are not numerical performance evidence.
- Additional process-local generation limits (six per account/hour; sixty shared/day) protect the intended free-tier key. Actual account quota and billing must be verified separately; provider rate limit failures do not retry or impede manual logging. Process restart resets counters; multi-instance deployment requires reviewing shared limits.
- Read-only local history/outcomes remain available after revocation; exact consent and context are rechecked before inference/return/acceptance. Account export/deletion covers owner-private history. Cross-document deletion/consent/start/publish races remain bounded but are not transactions.
- Do not commit `GROQ_API_KEY`, share it with clients, use real fitness records for evaluation or deploy publicly before release review.

## Evaluation requirements
Block release on any privacy, consent, injection disclosure, fabricated performance or safety failure. Keep [live evaluation](12-AI-EVALS.md) synthetic and quota reserved. Store no credentials, private prompts or raw provider errors.

## Phase 16 verification

[Threat model, owner boundaries, monitoring and launch gates](16-PRODUCTION-SECURITY-PRIVACY.md) supersede earlier production assumptions. Require a single verified ingress, one writer process, validated indexes, tested recovery and approved privacy notices. Preserve owner-scoped sync, explicit inference consent and disabled Google Health.
