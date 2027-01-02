# GymTracker V2 deployment

**Public launch is on hold.** Use the [security checklist](SECURITY.md) before enabling invited testers. The [Render Blueprint](render.yaml) targets a separate free service in Singapore. It pins a feature branch and disables automatic deployment. Confirm the intended branch and exact CI-tested commit before applying it. Keep the existing service and traffic unchanged until approved.

## Service

Use Node 24 with one Express process serving the compiled frontend and API. The Blueprint contains the build and start commands. Use `/ready` for readiness and `/health` for liveness. Test HTTPS and authentication independently of health probes.

## Render configuration

The Blueprint declares 15 variables. Six have preset values and nine require a value during Blueprint setup. These counts describe the template. Manual Render settings may differ.

| Variable | Value or purpose |
| --- | --- |
| NODE_VERSION | 24 |
| NODE_ENV | production |
| SERVE_FRONTEND | true |
| VITE_API_BASE_URL | /api |
| VITE_TESTER_BUILD | true |
| APPROVED_NOTICE | closed until notice approval |
| MONGO_URI | Authenticated TLS MongoDB SRV URI with path /Gym_Tracker on the approved V2 cluster. Legacy paths /gymtracker_v2_dev and /gymtracker_v2_prod remain supported |
| INITIALIZE_EMPTY_DB | no for an existing database. See first startup below |
| GOOGLE_CLIENT_ID | Dedicated Google web client |
| GOOGLE_CLIENT_SECRET | Private Google client secret |
| GOOGLE_CALLBACK_URL | Exact HTTPS origin plus /api/v1/auth/google/callback |
| FRONTEND_URL | Assigned HTTPS origin without a trailing slash |
| FRONTEND_ORIGINS | Same single HTTPS origin |
| TESTER_EMAILS | Private comma-separated list of exact verified emails |
| GROQ_API_KEY | Private provider credential for optional AI |

### First startup

Restrict database access to the intended V2 service. Verify the database host, name, permissions and backups. Keep `INITIALIZE_EMPTY_DB=no` for `gymtracker_v2_dev`. Startup requires the existing catalog and never seeds that database. Keep development separate from the new production database. Use `INITIALIZE_EMPTY_DB=yes` only for a confirmed new `Gym_Tracker` or `gymtracker_v2_prod` database with no collections. Return it to `no` after initialization. A partial catalog blocks startup. Investigate before writing anything. Never run development migrations against production.

Register the exact origin and redirect URI with [Google](https://developers.google.com/identity/protocols/oauth2/web-server) and add approved test accounts. On the free Render web service, omit `TRUSTED_PROXY_IP`. The backend trusts one hop only when Render identifies a web service and its assigned onrender.com URL matches the configured HTTPS origin. Before changing plan or network topology, review direct access and set a verified ingress IP if there are other paths. Other hosts require a verified `TRUSTED_PROXY_IP`.

Before enabling testers, confirm HTTPS forwarding, CORS, cookie flags and cross-origin rejection. Check that the rightmost forwarded address distinguishes clients and that supplied forwarding headers cannot override it. Keep registration closed until operator and legal approval. Only then set `APPROVED_NOTICE=india-test-v1` for the private tester list. Update the server, consent form and approval setting together for future notice versions.

## Release checks

- [ ] Confirm the candidate SHA, both CI workflows, region, plan, secret configuration and backup restoration.
- [ ] Verify live Google sign-in, rejected invitations, age restrictions, account isolation and session revocation with disposable users.
- [ ] Check the 288 exercises, plans, workout completion, history, profile exports and deletion.
- [ ] Test AI consent, [provider quotas](https://console.groq.com/docs/rate-limits), failure handling and manual logging during an outage.
- [ ] On Android Chrome and iOS Safari, test browser and installed app, keyboard, rotation, large text, themes, background rest timer and offline restart. Reconnect after an interrupted finish and verify one history entry. Test two-device conflicts, device export and updates with pending drafts.
- [ ] Monitor readiness, request latency, errors, conflicts and quota events. Stop on lost writes, duplicated records or cross-account exposure. Record actual results and obtain separate approval before changing traffic or registration.

## Backup and rollback

Keep encrypted backups outside the application with separate access controls. Document expiry, recovery owner, maximum data loss and actual restore time. Before rollback close sign-in, freeze writes and preserve pending device data. Return only to a known compatible build with equivalent access controls. Keep prior hashed assets available where possible. If no safe version exists, keep access closed.

Restore into an isolated empty database. Compare collection counts, document digests, indexes and expiry settings. Invalidate restored sessions and OAuth transactions. Reconcile later writes and account deletions. Verify isolation, exports, history and exactly-once workout synchronization. Never overwrite the live database or switch traffic without approval.
