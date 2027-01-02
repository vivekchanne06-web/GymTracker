# GymTracker V2 security

## Reporting

Report suspected issues privately to the repository owner through GitHub private vulnerability reporting if enabled. Otherwise request a private channel without disclosing details. Include the affected build, approximate time, impact and a redacted request ID. Never attach live records, cookies, token-bearing URLs, secrets or database archives. Use disposable fixtures for reproduction.

## Access and privacy

- Production registration is restricted to invited, verified Google accounts. The [tester form](frontend/public/tester.html) requires an India residency and adult declaration plus acceptance of the [privacy notice and terms](frontend/public/privacy.html). The server checks age against the India calendar at onboarding and profile changes. These are self-reported details.
- Keep public access closed. Changes to the tester list require applying the updated server configuration. Arrange exports before removing access. Sessions expire after 30 days or seven days idle. Offline data can remain accessible for up to 24 hours after verification, including after remote revocation. Sign-out locks the device journal. Export unsynced work before clearing storage.
- Keep Google, Groq and database credentials in backend secret storage. Client variables are public. Reject unknown origins and never trust an unverified proxy. Limit access to logs, backups, exports and the invitation list.
- AI sharing requires separate consent. Maintain the [versioned disclosure](backend/src/services/ai/consent.policy.ts). Withdrawal blocks new authorized requests. Manual tracking must remain available. Review [Groq data handling](https://console.groq.com/docs/your-data) before enabling AI.
- Before testing, confirm the operator, contact, effective date, grievance procedures, age rules, processing regions, retention, backup expiry, deletion reconciliation and incident obligations with the owner and counsel. Review the [DPDP Act](https://www.indiacode.nic.in/bitstream/123456789/22037/1/a2023-22.pdf), [commencement notification](https://www.meity.gov.in/static/uploads/2025/11/c56ceae6c383460ca69577428d36828b.pdf), [DPDP Rules](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf) and [CERT-In directions](https://www.cert-in.org.in/PDF/CERT-In_Directions_70B_28.04.2022.pdf). Earlier proposed retention periods remain unapproved.

## Incident response

Restrict the incident record. Stop affected traffic, preserve redacted evidence, invalidate affected sessions and coordinate credential rotation. Identify affected users, processors and backups. Escalate immediately to counsel for notification deadlines. Document containment, [recovery tests](DEPLOYMENT.md) and follow-up. Prevent deleted records from returning during restoration.
