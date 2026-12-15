# GymTracker V2 — Security Architecture

## 1. Security Objectives

- Protect user identity and private fitness information.
- Prevent unauthorized access and cross-user data exposure.
- Maintain secure authentication sessions.
- Preserve V1 production data.
- Apply least-privilege access and privacy by design.

## 2. Authentication

- Email and password authentication.
- Argon2id password hashing.
- Email verification and secure password reset.
- Cryptographically random opaque session tokens.
- Hashed session tokens stored in MongoDB.
- HttpOnly, Secure and appropriate SameSite cookie attributes.
- Session expiration and server-side revocation.
- Session rotation after authentication and privilege changes.
- Login attempt limiting.
- Account suspension and session invalidation.
- Generic authentication errors to prevent account enumeration.

Authentication credentials must never be stored in localStorage or sessionStorage.

## 3. Authorization

Every authenticated request must receive a server-controlled identity:

```typescript
interface AuthContext {
    userId: Types.ObjectId;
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

## 5. Resource Access Matrix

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

## 6. API Security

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
- Password reset.
- Email verification.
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

## 15. Account Export

Users must be able to export their own application data.

Exports must exclude:

- Password hashes.
- Session tokens.
- Internal credentials.
- Other users' information.
- Restricted security logs.

Export files must have restricted access and limited availability.

## 16. Account Deletion

Account deletion requires:

1. Reauthentication and confirmation.
2. Marking the account as pending deletion.
3. Revoking all authentication sessions.
4. Blocking new writes and background operations.
5. Removing owned records and external files.
6. Invalidating private caches.
7. Removing account identity.
8. Applying documented backup retention and restoration policies.

Deletion operations must be recoverable from partial execution and safe to retry.

## 17. Audit Logging

Security events to record:

- Successful and failed authentication.
- Session revocation.
- Password changes.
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

## 19. Public Release Requirements

- Authentication and authorization completed.
- Cross-user isolation tests passing.
- Secure session management verified.
- Distributed or shared abuse protection configured.
- Dependency vulnerabilities reviewed.
- Account deletion and export verified.
- Backup restoration verified.
- Privacy and data retention policies reviewed.
- Production security configuration verified.

## 20. Implementation Status

This document defines the proposed security architecture.

Authentication, authorization, account management and security infrastructure will be implemented during their respective development phases.

No security implementation or database modification is performed during Phase 01.