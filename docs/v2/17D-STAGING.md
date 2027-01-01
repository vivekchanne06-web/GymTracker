# Phase 17D · Isolated staging verification

**Plan only. All checks pending.** No environment, billing change, domain, vendor account or deployment authorized by this document. Use an existing approved private environment or stop. Never attach production storage or shared credentials.

## 1. Establish isolation

- [ ] Name the test operator and recovery reviewer. Record candidate SHA, previous compatible build, UTC window and approved synthetic accounts A and B. Require green backend and frontend CI for the candidate.
- [ ] Restrict an HTTPS origin to testers with private network access or an authenticated gateway. Ensure the callback works in a tester's browser through that same boundary. Keep automatic deploys off. Use one application instance. Run the Node 24 production build with same-origin /api and SERVE_FRONTEND enabled.
- [ ] Use a dedicated test database, least-privilege credential, independent backup location, staging-only secrets, OAuth project and log destination. Check redacted host and database identifiers against an explicit staging allowlist before seeding or restoring. Abort on missing or unexpected targets. No copies of user records. Disable live AI and outbound notifications by default.
- [ ] Set FRONTEND_URL and FRONTEND_ORIGINS to the single staging origin, TRUSTED_PROXY_IP to the known ingress address and MONGO_URI to the isolated database. Check production-mode startup guards and ownership readiness. Never relax a guard to make staging boot.
- [ ] Seed public exercises and two synthetic journals with recognizable, different workout counts. Confirm /health and /ready, the build identifier and environment marker. Verify a client outside the access boundary cannot load the app. Confirm no staging request or alert is routed to production.

## 2. Google sign-in verification

- [ ] Use a separate Google web client in testing with only authorized testers. Register the exact HTTPS origin followed by /api/v1/auth/google/callback. Match GOOGLE_CALLBACK_URL, put client ID and secret in staging-only configuration and request only identity, email and profile. See [Google web server OAuth guidance](https://developers.google.com/identity/protocols/oauth2/web-server).
- [ ] A signs in for the first time. Expect one account and setup. Complete a synthetic workout, sign out and return. Expect the same profile and record. Cancel a fresh authorization and repeat after an expired transaction. Expect a recoverable sign-in screen and no new authenticated session.
- [ ] Check host-scoped Secure, HttpOnly and SameSite cookie properties without recording values. Inspect redacted logs for accidental authorization codes, callback queries, cookies, names or email. Verify logout in two browsers, remote revocation on reconnection and sign-in after expiry.
- [ ] Switch to B on the same browser. Check journal, private exercise search, history and exports show only B. Reopen A and reconcile its pending work. Delete B only after confirming the disposable identifier. Validate session invalidation and absence of B's active records.

## 3. Monitoring and load

- [ ] Collect route templates, status counts, duration percentiles, memory, restart count, database timing, readiness, sync conflicts, unresolved retries, duplicate finishes, OAuth failures, deletion errors and AI quota events. Restrict logs to release, time, random request ID, route template, bounded error code and timing. Exclude raw URLs, stack payloads, identity, journal content, prompts, headers and credentials.
- [ ] Test alarms in a private test sink. Use a synthetic provider failure, a staging-only database disconnect and an interrupted finish. Expect readiness failure, recovery notification, one saved workout and redacted evidence. Record detection, acknowledgement, recovery and operator. Never send real-user notifications.
- [ ] With synthetic accounts start at 10 concurrent users for 15 minutes. Record warm and cold results separately. Repeat at 25 only after meeting the target. Proposed stop thresholds are 5xx over 1%, p95 above 2 seconds for five minutes, memory above 80% of the tier limit, or repeated failed readiness. Immediately halt on cross-user exposure, lost writes or duplicate entries. A successful trial establishes only that tested envelope.

## 4. Restoration and rollback exercise

- [ ] Proposed owner targets are a maximum 24 hours of server data at risk and a four-hour recovery time. Offline changes still on a device are outside the server backup. Confirm these targets and backup expiry before release.
- [ ] Take an encrypted snapshot of the isolated fixture, record time and integrity digest, and store keys separately. After the snapshot, add a workout for A and delete B. Preserve a protected synthetic deletion record and the post-snapshot change log.
- [ ] Restore into a third empty, disconnected database. Check the target again before writing. Compare collection counts, ordered digests, ownership, indexes and TTL definitions against the snapshot manifest before expiry changes. Invalidate sessions and OAuth transactions on the restored copy. Reapply B's deletion and reconcile A's later write exactly once. If reconciliation is unavailable, record a failed gate.
- [ ] Connect an isolated test instance to that copy. Verify sign-in, history, export, one offline replay, deletion and absence of B. Record actual missing time and elapsed recovery time including verification. Do not cut over live traffic.
- [ ] With one pending workout, switch staging to the last compatible app, worker and assets. Keep old hashed assets available. Reopen after all old clients close. Confirm pending work, reauthentication, history and one synchronized finish. Avoid destructive conflict actions on builds missing the fix. Return to the candidate and repeat.
- [ ] Preserve redacted evidence. Revoke temporary access, retire staging credentials and dispose of fixtures and backups under the approved schedule. Document every failed or blocked case with owner and retest date.

**Evidence row per check** · ID | SHA | UTC | environment | tester | expected | actual | pass/fail/blocked | redacted evidence | next action. Unchecked items remain unverified.
