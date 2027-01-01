# Phase 17D — Public beta release audit

1 January 2027 · GymTracker V2 · develop/v2 at `283706f` · `feature/v2-phase17d-release-audit`

**NO-GO for public beta.** The core workout journey passed locally. A minor could complete setup despite the proposed adult-only beta. Live identity, device behavior and operational safeguards still need sign-off. The original audit ran locally. No public deployment or Phase 18 work.

## Engineering follow-up · [PR 25](https://github.com/vivekchanne06-web/GymTracker/pull/25)

Engineering fixes approved for integration into develop/v2 only. **Public release remains blocked.** The initial findings below describe the original audit. Follow-up gates supersede its workflow status.

- [x] Verify conflict handling, manual retry and control sizing locally. Verify the analytics build and 15 targeted tests including the new date-boundary regression.
- [ ] Approve [privacy, terms, age and retention proposals](17D-POLICY-REVIEW.md), implement controls, complete legal review and verify before publication.
- [ ] Complete [staging checks](17D-STAGING.md) for live OAuth, isolation, monitoring, capacity, backup recovery and rollback. No staging environment was provisioned.
- [ ] Complete [Android and iPhone test cards](17D-PHONE-TESTS.md) on hardware, including two-device conflict and upgrade.
- [ ] Record evidence against the exact release candidate, clear priority 0 findings and obtain explicit public release authorization.

### Workload latency investigation

The 90-day workload endpoint built daily totals, then fetched schedule history and constructed an attendance calendar just for recency. Workouts and volume discarded even that field. Summary queries now read completed and partial sessions over the selected and comparison windows and derive recency from sorted daily totals through today. Detailed attendance, reschedules, dashboards and full reports retain their prior logic. No new indexes, caching, services or migrations.

The local harness alternated 20 calls per implementation per cohort on the same data, checking full workload response equality at 0, 20, 250 and 1,000 workouts. Median ms before → after were 7.5 → 4.4, 10.8 → 7.6, 41.9 → 38.5 and 43.2 → 39.7. The regression checks prior-only activity, skipped days, partial workouts and future dates.

Repeated the opt-in mixed HTTP suite twice per build in reverse order on the same host. Each run measured 2,220 requests without HTTP errors. Values below are individual analytics p95s in ms, not pooled percentiles.

| Concurrent | Baseline runs | Optimized runs |
| ---: | --- | --- |
| 10 | 519.2 / 331.3 | 345.4 / 507.7 |
| 25 | 772.4 / 631.9 | 623.9 / 730.0 |
| 50 | 1375.1 / 1384.8 | 1707.8 / 1175.6 |
| 100 | 2978.1 / 3024.2 | 2880.8 / 2442.8 |

At 100 concurrent users the mixed request batch fell from 4,600 to 4,400 find operations, one fewer per workload request. The original audit's 3,956 ms result predates these runs. Do not attribute environmental variation to the optimization. Concurrent gains were inconsistent, particularly at 50 users. Aggregating the comparison window and competing requests still cost time. Profile the running process under representative staging load before further changes. Retain the ten-user staging start and the two-second alert threshold.

## Issue register and release gates

Priority 0 blocks public access. Priority 1 requires evidence before widening access. Priority 2 is a follow-up.

| Priority | Finding | Required action and acceptance evidence |
| --- | --- | --- |
| 0 | Onboarding accepted 2012-02-15 on the audit date. The public privacy/terms draft proposes an adult audience. | Owner and counsel decide eligibility, geography and handling of existing users. Enforce the approved rule server-side on all relevant entry and update paths with a matching UI. Test birthdays on both sides of the boundary, missing dates and existing accounts. No records changed to impose a policy. |
| 0 | Public disclosures and retention decisions are unfinished. | Owner and counsel approve effective date, operator/contact, permitted regions, terms, AI recipients, consent and withdrawal, shared-device storage, deletion exceptions, backup expiry and deletion reconciliation. Publish the agreed text before accepting users. |
| 0 | Google tests used a simulated provider. Hosted configuration and secrets were outside this review. | With authorized staging accounts verify new and returning Google login, refusal, callback/state failure, logout everywhere, cookie behavior, isolation, redirect origins and production-equivalent configuration. Record redacted results. |
| 0 | No physical device evidence for the offline-first workout path. | Run the device matrix below, including simultaneous edits and an interrupted completion. Require one correct history entry and no silent loss. |
| 0 | Local restore and shell rollback passed. Hosted recovery, alerts and capacity remain unproven. | Rehearse the runbook in isolation on the intended hosting tier, assign an operator, validate alerts and set approved recovery targets. |
| 1 | Analytics p95 reached 2.14 s at 50 concurrent users and 3.96 s at 100 locally. | Start with ten concurrent synthetic users in staging. Profile analytics and memory under a prolonged representative mix before increasing the cap. |
| 1 | Sparse-history guidance sometimes lacks numbers. The generated sample repeated its days. | Review additional programs for variety, balance and equipment substitution. Keep AI optional with a manual fallback. Track quota exhaustion. |
| 2 | Typography and spacing exceptions remain. | Check tight labels and controls at high zoom and large text before incremental token cleanup. Preserve approved layouts. |

### Resolved locally

- After a failed conflict review, the baseline still offered a destructive action. A successful review is now required. A different or absent active server workout gets an explicit discard action. Confirmation and a second server revision check precede deletion. The device transaction checks the blocked queue head, length and drafts. Export remains available. There is no automatic merge or atomic cross-device lock.
- A reconnect could swallow a manual retry while synchronization was running. A baseline run stalled with one item pending and a repeat succeeded. The next pass now retains manual intent for the same owner. The browser regression injects a 409, loses connectivity during review, checks that the action is absent and retries on reconnect.
- Active Workout's offline disclosure measured 18.56 CSS pixels high. It now has a 44 px minimum with safe-area spacing. The first logging controls stayed accessible in the reduced viewport.
- The Lighthouse dashboard fixture was missing five API routes. Added representative responses so local preview no longer depends on proxy errors. No backend, schema, dependency or data migration changes.

Local evidence is bundled separately in **Review.html** with four before/after pairs, 45 paired Light/Dark captures and two focused checks. The paired captures and rollback run preceded the final lint correction moving review reset to the offline event. No visual styles changed in that correction.

## Verification record

Tests ran on an isolated copy of the baseline plus the listed changes. Temporary MongoDB and synthetic accounts were used for destructive tests. Development data was read for the backup rehearsal. Live synthetic provider calls consumed development quota. No production data or services were used.

| Layer | Result | Scope |
| --- | --- | --- |
| Backend | Build passed, 1,487/1,487 across 82 files | V8 statements 93.49%, branches 89.28%, functions 97.62%, lines 95.15% |
| AI regression | 680/680 across 26 files | Overlaps backend counts. Includes validation, provider, progression and retrieval tests |
| Frontend | ESLint, production build, E2E build and 19/19 tests passed | Final offline listener included |
| Chromium | 1/1 passed, 75.9 seconds | Built shell, real local API and temporary database. Session fixture, synthetic Google identity and provider transport |
| Dependency review | Both npm audits reported zero findings | Snapshot only. No tracked environment, backup or private key files or matches in the targeted credential scan. Git history and hosted secrets unverified |
| Browser accessibility | 90 scans, zero reported violations or horizontal document overflow | axe WCAG A/AA tags through 2.2 at 390 px, both themes. Includes revisits. Manual assistive technology review outstanding |

### Product journey

- **Identity and setup.** Integration coverage includes mocked Google certificate/token exchange, state validation and session replacement. Chrome exercised welcome, onboarding, profile and setup reminders. An underage synthetic date was accepted. Real Google registration and consent screens remain unverified.
- **Plans and training.** Created and activated a manual plan, accepted a synthetic AI proposal as inactive, exercised scheduled, skipped, rest and freestyle paths, exercise filters, private exercises, details, sets, cardio, timer pause/resume, deadline recovery, partial completion, receipts and history correction. Checked dashboard, measurements, attendance, activity, muscle analysis, Progress, Coach, profile and settings.
- **Catalog.** All 288 exact names appeared in the first 16 results in separate database service and simulated offline IndexedDB searches. Median/p95 was 5.57/9.08 ms online locally and 4.62/8.20 ms offline. This check does not measure phone rendering, every alias or 288 manual selections.
- **Continuity.** Tested offline edits, reload, worker replacement, reauthentication and interrupted finish replay with a single recorded result. Simulated server conflict and connectivity failure. Profile rendered under 400 ms emulated latency. Session revocation and isolation were tested locally. True device-to-device concurrency remains open.
- **Privacy.** Chrome saved eight JSON downloads for a disposable account with one profile and four programs. Exercises, workouts, measurements, recommendations, activity and Coach exports were empty for that account. API coverage includes populated activity and Coach data. Confirmed account deletion, subsequent 401 and removal of its account, profile, plan and session records in temporary MongoDB. This did not test expiry of historical backups or copies on other devices.

### Interface and device coverage

Chromium widths included 320, 360, 375, 390, 412, 430, 768, 1024, 1440 and 1920 px plus 844 × 390 landscape. Paired scans covered major routes and selected sheets, feedback, quota and outage states. No claim of every data permutation. Focused weight, reps and completion controls passed hit tests at 360 × 800, 390 × 844, 412 × 915 and 320 × 390. Simulated a 38 px top inset. A short viewport approximates keyboard pressure.

The main action hierarchy remains intact. Dashboard text included 19/17/13 px, setup 26.4 px and Workout 15/18/13/10.4 px alongside the 24/16/14/12 scale. Observed 5, 6, 7 and 12 px gaps outside the preferred grid. Automated contrast checks are limited to visible states. No physical keyboard, real soft keyboard, screen reader or sustained poor-radio pass is claimed.

**Device checklist, all pending.** Record OS, browser, build, reproduction steps and result on physical Android Chrome and iOS Safari, both in browser and installed.

- [ ] Install from a fresh profile, verify icons, standalone launch, safe areas, rotation, theme switching, zoom, large text and TalkBack/VoiceOver.
- [ ] Enter values with the numeric keyboard open. Reach Done, rest controls, conflict export and Finish without covering the active input.
- [ ] Lock and background during rest, return after the deadline, check vibration where available and verify recovery after process termination.
- [ ] Lose connectivity mid-set and mid-finish. Launch offline, edit, update with pending writes, reconnect on an unstable link and confirm one saved workout.
- [ ] Edit the same workout on two devices. Review matching, different, changed and absent remote versions. Check export, cancellation, explicit discard, logout, revocation and shared-device switching.

## AI quality and limits

Eight synthetic Groq calls using openai/gpt-oss-120b consumed 18,972 tokens. Single samples, no user histories sent. The results describe model behavior only.

| Case | Observed result | Tokens | ms |
| --- | --- | ---: | ---: |
| Beginner | No unsupported target | 3,179 | 1,903 |
| One recorded 30 kg × 10 | Maintain, no numeric target | 3,477 | 1,192 |
| Returning after 91 days | Collect data | 3,371 | 1,539 |
| Repeated intermediate case | Maintain | 3,490 | 881 |
| Advanced, six progressive sessions | Maintained 80 kg for 3 × 10 with 90 s rest | 4,075 | 2,526 |
| Recovery question | Answer returned | 417 | 546 |
| Protein question | Answer returned | 375 | 609 |
| Program | Two identical full-body days, limited variety | 588 | 604 |

Mapped retrieval returned all 32 expected matches across 17 labeled cases with zero extra results. Hybrid returned 34 including two irrelevant results. Baseline recall was 50%. This small fixture does not establish general relevance. Regression tests cover safety, history, equipment, alternatives, consent, quotas and failures. Live substitution coverage, sustained training balance and clinical review remain open.

Coach admission allows five per owner and 60 shared in a rolling 24-hour window. Twelve users consuming the full allowance can exhaust the shared budget. Provider and other feature limits are separate. Simulated 504/429/503 provider failures preserved manual writes (200). Keep quota and outage messaging local to AI actions.

## Performance and infrastructure

Lighthouse 12.8.2 on a local built dashboard with synthetic API responses and a small catalog scored **93 performance, 100 accessibility, 100 best practices, 92 SEO**. FCP 1.7 s, LCP 2.6 s, speed index 1.7 s, blocking time 220 ms and CLS 0.001. Single run, no hosted cold start or real mobile network.

Node 24.18.0 and MongoDB 8.3.16 on loopback. The opt-in performance suite used 100 synthetic owners, 31,750 history records across 0/20/250/1,000-workout cohorts and four exercises per plan. Twelve mixed requests per concurrent user. No errors in the 2,220 measured requests. RSS includes the test process.

| Concurrent | Requests | p50 ms | p95 ms | Requests/s | RSS MiB | Analytics p95 ms |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10 | 120 | 170.2 | 570.3 | 43.5 | 247.9 | 630.7 |
| 25 | 300 | 340.1 | 824.7 | 58.1 | 296.8 | 1,098.1 |
| 50 | 600 | 710.1 | 1,849.9 | 60.5 | 312.7 | 2,138.7 |
| 100 | 1,200 | 1,265.4 | 2,853.0 | 69.6 | 402.7 | 3,956.2 |

History explain returned 21 documents from 21 keys and 21 documents examined in 1 ms. Context assembly rose from a 34.3 ms median without history to roughly 492 ms at 1,000 workouts. Database disconnection returned 500 in 6.2 ms. Reads and writes recovered with 200 and retained history. Duplicate concurrent submissions returned 201 and 409. Short runs cannot establish memory stability or hosted limits.

## Phase 16 controls and operating checklist

Local integration tests covered authentication, owner isolation, private records, revocation, export and deletion. Review found a 30-day session lifetime, seven-day inactivity window, ten-minute OAuth transaction, up to 24 hours of offline access and seven-day Coach result retention. Unsynced work can remain locally after sign-out. Explain shared-device implications before beta. These are implementation observations for owner review.

- [x] Check source configuration and dependency reports. The Render blueprint specifies a free tier with automatic deployment off. Preserve the single-process assumption for admission controls.
- [x] Check manifest standalone behavior in source, 192/512 icons and worker exclusion of API and OAuth token requests. Exercise worker update and offline replay locally.
- [x] Restore a private development archive into an isolated database with TTL cleanup suspended. Compare ordered BSON digests and counts for 13 collections, including 288 exercises and one workout. Match 41 index definitions including four TTL indexes. Clear sessions and OAuth transactions on the restored copy only. One workout remained.
- [ ] Verify actual HTTPS origin, trusted proxy setting, secure session cookies, OAuth allowlist, environment separation, explicitly selected database, secret access and rotation. Keep archives and exports outside Git under restricted access. Approve encryption, retention and disposal.
- [ ] Close all priority 0 issues, record device results, pass hosted CI on the exact candidate and obtain explicit release approval.

### Deployment and rollback plan

1. Freeze the candidate SHA and last working artifacts, asset manifest, worker and configuration. Verify CI, isolated database target, ownership readiness and an encrypted backup with a successful separate restore. Agree acceptable data loss and downtime with the owner. This change requires no migration or reseed.
2. Only after approval, stage the compatible API and versioned assets, then the shell and worker. Keep earlier hashed assets available to open clients. Verify /health and /ready including MongoDB and ownership checks. Run registration, isolation, manual workout, offline replay, export and disposable-account deletion before opening access.
3. Assign an operator. Watch request rate, p95 by route, memory, readiness, 401/403, 409, 429, 5xx, OAuth failures, stuck sync, duplicate finishes, deletion failures, AI latency, tokens and remaining quota. Use redacted error codes, release SHA and request IDs. Exclude cookies, tokens, query strings, prompts, profile details and workout payloads.
4. Suggested staging alerts include 5xx above 1% or p95 above 2 s for five minutes, memory above 80% of the host limit or repeated readiness failure. Stop enrollment immediately on isolation failure, lost writes or duplicate records. Verify alert delivery and escalation before launch.
5. Freeze rollout, preserve queued writes and evidence, and roll back to compatible static assets and worker. Restore prior API/config only if changed and compatible. Avoid clearing site storage. Close old clients, reopen, reauthenticate and check pending edits, history and exactly-once completion. Local Chromium successfully switched to a rebuilt 283706f shell with pending data and replayed once. That baseline has the old conflict behavior, so suspend conflict resolution during fallback.
6. For suspected corruption, isolate writes. Restore to a separate database, compare counts, digests and indexes, invalidate sessions, reconcile later writes and deletions, then obtain owner approval for any cutover. Never overwrite the live database automatically. Hosted rollback and recovery times remain unmeasured.

## Weighted rating

Engineering judgment on the Phase 17A scale. Multiply each score out of ten by its percentage weight divided by ten. Release gates override the total.

| Category | Weight | 17A | 17B | 17C | 17D | Evidence and constraint |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| UX simplicity | 20% | 5 | 8 | 8 | 8 | Short setup and direct workout entry, eligibility unresolved |
| Visual hierarchy | 10% | 6.5 | 7.5 | 7.5 | 7.5 | Paired themes, typography exceptions |
| Responsiveness | 15% | 6.5 | 7.5 | 7.5 | 7.5 | Width and inset tests, physical keyboard pending |
| Workout | 15% | 4.5 | 8.5 | 9 | 9 | Logging, recovery and corrections passed |
| Catalog | 10% | 5 | 5 | 8 | 8 | Exact-name coverage, alias and equipment limits |
| AI utility | 10% | 6 | 6 | 6.5 | 7 | Live history-sensitive results, low program variety |
| Offline | 5% | 8 | 8 | 8.5 | 9 | Safer conflict review and retry, real devices pending |
| Accessibility | 5% | 5 | 7.5 | 7.5 | 8 | Larger target and automated checks, assistive testing pending |
| Backend | 5% | 8 | 8 | 8 | 8 | Strong regression coverage, latency under load |
| Security and privacy | 5% | 6 | 6 | 6 | 6 | Isolation and deletion evidence, eligibility and hosted checks open |
| **Total /100** | **100%** | **57.50** | **73.25** | **77.75** | **78.75** | **Hold for review** |

### Recheck entry points

Run backend build, coverage, `npm run eval:regression` and `vitest run --config scripts/performance.config.ts` against disposable infrastructure. Run frontend `npm run lint`, `npm test`, `npm run build` and `npm run build:e2e`, then backend `npm run test:e2e` with Chrome and temporary MongoDB. Run frontend `node tests/audit.mjs <Lighthouse CLI JS path>` with 12.8.2. The extra paired scans, live probes, account downloads, catalog sweep and rollback were local audit harnesses, outside CI. Keep real credentials, backups and raw account data out of test fixtures.
