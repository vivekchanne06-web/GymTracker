# Phase 15 — Health and activity integration

## Available in the web app

Today → Daily activity records a single manual total per local day. Choose a date to load and replace its totals or delete it. Walk and run distance share one combined field in metres. Enter active minutes separately. Blank means unknown and zero means recorded inactivity. Profile → Activity & Health sets optional goals. View trends shows rolling 7 or 30 calendar days ending on the selected date, including a daily list. Only known values count toward totals and the current goal comparison. Grey indicates no measurement. There is no historical goal schedule, calorie estimate or food adjustment.

Activity uses the profile timezone (default Asia/Kolkata). Calendar arithmetic avoids assuming 24 elapsed hours across DST. Changing zones does not move old dates. Corrections retain the original zone. The last completed write wins. Manual data is independent of gym attendance, volume and workout sync.

## Provider decision

| Candidate | Feasibility for this PWA |
| --- | --- |
| [Google Health API](https://developers.google.com/health) | Preferred cloud option for supported Fitbit, Pixel Watch and participating apps or devices syncing to the authorized account. Availability depends on actual source, sharing and permissions. Never assume all local Android steps are present. |
| [Google Fit](https://developers.google.com/android/reference/com/google/android/gms/fitness/package-summary) | Deprecated APIs excluded. |
| [Health Connect](https://developer.android.com/health-and-fitness/health-connect) | Android device data requires an Android client and user permissions. The browser cannot query its local store directly. |
| [HealthKit](https://developer.apple.com/documentation/healthkit) | Apple device health store access requires native entitlements and authorization. No browser bridge here. |

[Setup](https://developers.google.com/health/get-started) and [scopes](https://developers.google.com/health/scopes) point to a separate OAuth grant for https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly. Confirm its classification and exact exposed data in Cloud Console before seeking approval. Request no additional categories or write access. Sign-in remains unchanged.

[Verification](https://developers.google.com/health/app-verification) describes a 100-user unverified cap, public verification, scope justification and a third-party security assessment for restricted access. Plan for [annual re-verification](https://support.google.com/cloud/answer/13463073) and possible assessor fees, remediation and secure key management. Obtain a quote and budget approval. No project-specific pricing or assessment approval was established. [Published default quotas](https://developers.google.com/health/rate-limits) are 86.4 million requests/project/day, 120,000/project/minute and 300/user/minute. Check actual project quotas and seek a grant limit increase before exceeding 10,000 sign-ups or reauthorizations in 24 hours.

No approved Health project, test account, verification or cost clearance was established. No Health OAuth, credentials, import, energy, sync, disconnect or imported-data deletion controls are enabled. There are no stored grants, provider records or pending jobs. No live provider tests were run.

## Requirements before enabling imports

- Review permitted uses and disclosures. Obtain explicit separate consent. Bind single-use state to the owner and session, use PKCE where supported, verify granted scopes and handle denial before fetching. Keep tokens and sensitive provider records encrypted server-side under managed, rotatable keys. Never log payloads or credentials.
- Start with a bounded seven-day import. Refresh only on request, throttle by owner and update overlapping recent local days to catch corrections. Use provider-reconciled totals from one authorized source. Replace snapshots, never sum device feeds. Preserve source and successful sync time. A manual record overrides the entire imported day, even if partial. Deleting a correction would reveal the underlying import and requires disclosure.
- Respect Retry-After and use bounded backoff for transient failures. Stop on invalid grants or missing permissions. On disconnect or revocation cancel pending work, prevent stale writes, revoke credentials where possible and purge tokens, imports and caches. Provide independent import deletion and include it in account removal. Preserve manual totals on disconnect.
- Before release test callback replay, partial grants, refresh failure, revocation, outage, throttling, account removal during sync and deletion with mocked responses. These provider scenarios are deferred. Current synthetic tests cover reconciliation and unavailable endpoints only. Live testing requires specifically authorized accounts.

## Privacy and operation

Only today's manual summary and goals use the existing owner-scoped IndexedDB cache. Cached views show their date and retrieval time. Writes invalidate that device’s summary. Logout and account removal clear the current device cache through the journal lock. Other disconnected devices may retain stale data until reconnect or lease expiry. Device storage is not independently encrypted. Use a trusted device. History and edits require a connection. The service worker does not cache API responses.

Activity could contextualize training consistency but missing steps cannot establish rest or readiness. No activity records, goals or derived summaries enter AI prompts, retrieval, recommendations or telemetry. Any future external processing needs separate policy review and consent.

## Database setup

V2 disables automatic collection and index creation. Before enabling activity on a fresh development database, verify a private backup and explicitly run DailyActivity.createIndexes() on the guarded V2 connection. Check for a unique index on { userId: 1, localDate: -1, source: 1 } before accepting writes. No backfill is required.

## Post-merge verification

[PR #22](https://github.com/vivekchanne06-web/GymTracker/pull/22) merged into develop/v2 at 82e3d5a on 30 December 2026. Its file tree matched the approved ff2e740.

- [Backend CI](https://github.com/vivekchanne06-web/GymTracker/actions/runs/52689046765) passed 1,475 tests in 80 files. Coverage reached 93.59% statements, 89.43% branches, 97.76% functions and 95.19% lines.
- [Frontend CI](https://github.com/vivekchanne06-web/GymTracker/actions/runs/52689046852) passed including Chromium and the dashboard audit. Local backend build, test type checks, five activity tests, frontend lint, 15 frontend tests, production and E2E builds and Chromium activity and offline recovery passed. The 680-test AI subset also passed on the identical feature tree before merge.
- A private backup of gymtracker_v2_dev was restored to an isolated MongoDB instance after an initial restore timeout. Raw document comparisons ordered by ID and index names matched for all 12 original collections before and after explicitly creating the dailyactivities unique index. The new collection contained zero records.
- Ownership, program, session and activity index checks passed. Loopback health returned 200. Eight private GET requests including activity history and today returned 401 without credentials. All nine responses had no-store cache control. The 13 collections matched across the final checks.
- Login scopes remain openid, email and profile. Google Health remains disabled. No live provider test, production change or deployment.
