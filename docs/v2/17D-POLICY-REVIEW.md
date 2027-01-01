# GymTracker V2 · Proposed beta privacy policy and terms

**Owner review copy · Do not publish.** This is proposed language. The age gate, hosting controls and deletion schedule below are not release-verified. The existing in-app draft stays in place until approval and implementation.

## Decisions to record before publication

| Decision | Recommended disposition | Status |
| --- | --- | --- |
| Operator and scope | Insert legal operator, service address, privacy/support email, first country, hosting and processing regions, effective date and version. Start by invitation in one reviewed country. | Owner to supply |
| Eligibility | 18+ minimum and local adult age if higher. No parental-consent path. Collect a self-declaration before OAuth. Validate the existing birth date on the server at onboarding and profile changes. Avoid identity document collection. | Owner and counsel pending |
| Existing accounts | If missing or ineligible, restrict new tracking and AI, explain how to correct errors and retain access to support, export and deletion. Review offline leases and previously downloaded data. No automatic purge. | Owner and counsel pending |
| Retention | Adopt the schedule below only once the host can enforce it. Review dormant accounts annually, with notice before any future inactivity deletion policy. | Owner pending |
| AI | Separate opt-in, optional manual alternative. Prefer zero data retention if supported and verified. Otherwise disclose actual terms and obtain approval before enabling. | Owner and provider evidence pending |
| Legal review | Validate local grounds for each purpose, sensitive fitness data, notices, age assurance, cross-border recipients, withdrawal, complaint routes, response deadlines, rights and breach procedures. Review fitness disclaimers and consumer terms. | Counsel pending |

For eligibility testing use the local calendar birthday including leap-day boundaries, invalid and missing dates, edits, direct submissions and returning accounts. Exercise the current known failure with synthetic data. Before full registration, avoid retaining data from declined users except as needed for security and approved handling. Resolve any conflict between the pre-login declaration and date of birth before further processing.

## Privacy policy · proposed user copy

**[Operator]** runs GymTracker in **[territory]**. This notice takes effect on **[date]**. Reach us at **[contact and address]**.

### What we use and why

Google supplies your account identifier, verified email, name and optional photo link for sign-in. We use account and session information to secure your access. Your birth date, preferences, goals, experience, equipment and schedule help us determine eligibility and personalize training. Workouts, private exercises, notes, measurements, activity, plans and corrections power your journal, history and progress reports. Some of this information may reveal sensitive details about your health. Avoid entering unnecessary personal details in notes.

We process request timing, status, security events and technical information to prevent misuse and diagnose errors. Hosting providers may process network identifiers such as IP addresses. We do not sell your data or use advertising trackers. Google Health integration is disabled.

### Who receives information

Google provides identity services. **[Hosting and database providers, regions]** process and back up information for us. Authorized support staff may access information as needed to resolve issues or protect the service. We may disclose information when required by law. Processing may occur outside your country under **[reviewed transfer arrangements]**.

AI is optional. If you enable it, Groq processes selected details such as goals, recent training performance, equipment, effort, discomfort, relevant body weight and your selected question to return recommendations, answers or plans. You choose what to apply. Manage consent in Settings. Withdrawal stops new authorized requests and cannot recall previously sent information. You can log manually without AI. We retain recommendation history separately from short-lived Coach results.

[Groq's data controls](https://console.groq.com/docs/your-data) describe potential reliability and abuse monitoring retention of up to 30 days, subject to configuration and legal exceptions. **[Insert verified account setting and processing region.]**

### Cookies, devices and retention

Essential cookies support login and sessions. This browser caches app files, preferences, selected private views, workouts and drafts. Offline access may continue for up to 24 hours after verification even after remote revocation. Avoid shared devices. Signing out locks the journal and can leave unsynced data for your next sign-in. Browser eviction or clearing storage can destroy unsynced work.

| Data | Proposed period and treatment |
| --- | --- |
| Google login transaction | Valid for up to 10 minutes, single use |
| Sign-in session | Up to 30 days, with a seven-day idle limit and earlier revocation. Expired database rows may be cleaned up later |
| Profile, workouts, measurements, activity, programs, private exercises, preferences and recommendation history | Until removed where supported or account deletion. Review continued need annually |
| Coach results | Seven days. Usage counters support a rolling 24-hour limit. Counter expiry and record deletion are distinct |
| Browser data and exports | Local copies can persist until cleared. You control downloaded files |
| Operational logs | 14 days, restricted security events up to 30 days. Investigations or mandatory holds may require longer with documented review |
| Encrypted backups | Daily copies expire within 30 days. Restricted to recovery. Reapply deletions before reopening restored data |
| Deletion reconciliation | Keep a minimal protected deletion reference for 31 days to cover backup expiry, then erase it. Never include training content |

### Choices, deletion and complaints

Edit your profile, manage devices and request JSON exports in Settings. Sync and save anything you want to keep first. To delete, sign in again if necessary and type DELETE in Settings within 15 minutes of login. Confirmation removes active account records and sessions and attempts to clear this browser's journal. Clear other devices separately. Downloads, provider records and expiring backups can remain. A future login creates a new account.

Contact **[privacy email]** for access, corrections, deletion, portability, objections, restriction, consent withdrawal or complaints. We may need to verify your identity. **[Add local rights, regulator contact and response period.]** We will notify you of material changes before they take effect and request new consent where necessary.

## Terms of service · proposed user copy

1. **Eligibility.** You must be invited, live in **[territory]**, be at least 18 and meet the local age of adulthood. Use your own Google account and accurate information. Contact support if your eligibility information is incorrect.
2. **Your journal.** You retain rights to your content and authorize us to store, process, display, back up and synchronize it to provide the features you choose. Only enter information you have permission to share. Keep your account and devices secure.
3. **Fitness and AI.** GymTracker provides training tools and estimates. It cannot diagnose or treat conditions. Suggestions may be inaccurate or unsuitable. Check equipment, load conventions and your limits before using them. Stop if you experience pain and seek qualified professional guidance when appropriate.
4. **Fair use.** Respect privacy and service limits. Do not access others' accounts, disrupt the service or bypass restrictions. We may restrict access for misuse, security or eligibility concerns. Contact **[support]** to request review or help retrieving your data.
5. **Beta operation.** The beta is free. Features may change or become unavailable. Synchronization conflicts, outages or device loss can affect records. Keep independent exports. We will give reasonable notice of material changes or closure where possible.
6. **Ending use.** You may stop using the app or delete your account in Settings. The privacy policy explains remaining copies. Applicable consumer rights remain unaffected. **[Add approved governing terms and dispute contact.]**

## Publication controls

- [ ] Record signed versions of operator decisions and local legal review. Replace all placeholders, test contact and support procedures and reconcile the text with actual vendors.
- [ ] Implement and verify eligibility and retention controls before promising them. Verify deletion across active storage, pending offline work, restores and vendor systems. Document lawful exceptions and exact expiry of quota and consent records.
- [ ] Publish matching accessible text at sign-in and in Settings only after approval. Track version and acceptance independently from AI consent. Retain an approved change history.
