# Guided AI Coach (Phase 09)

Backend only. The existing manual tracking and activation flows remain independent. Existing AI users must review the expanded versioned disclosure at /api/v1/ai/consent and explicitly grant it again. DELETE revokes both optional AI workflows. The catalog can be browsed while signed in without a grant.

## API

All paths below follow /api/v1/ai/coach and the existing session, origin and no-store policies. No query parameters or prompt fields. Personal routes require current consent.

| Method and path | Contract |
| --- | --- |
| GET /categories | Seven category IDs |
| GET /questions | 35 guided questions and one optional onboarding review as of [Phase 10](10-RAG.md), with context, analytics, AI and retrieval requirements |
| POST /answers | {"question":"balance"} or {"question":"change","exerciseSlug":"squat"} for strength |
| GET /history/:question | Latest ten results for this grant and question, including program for proposal history |
| GET /quota | Remaining owner generations capped by available shared reservations |
| POST /proposals | {"mode":"rotation","split":"upper-lower","days":4,"minutes":45,"preferred":["Hinge"],"avoid":["Vertical Push"]} |
| POST /proposals/:id/decision | {"decision":"accept"} or {"decision":"reject"} |

Choose rotation or flexible-weekly, 1–7 days, 20/30/45/60/90 minutes and full-body, push-pull-legs, upper-lower, muscle-groups, custom, calisthenics or cardio. Optional movement pattern lists each accept up to 12 library enum values. Avoid filters exclude unknown movement metadata too. Preferred patterns, duration and split quality are soft constraints. Custom means a model-arranged split subject to the structured constraints. No narrative limitations, injury treatment, or free-text instructions.

The model chooses exercise indices per day from up to 250 active shared library entries using available equipment (bodyweight assumed), goals, limited recognized preferences, previous strength, recent work and program context. It cannot specify loads or arbitrary targets. The server assigns sets and applies existing workout program and tracking validation before preview and on acceptance. Acceptance creates an AI draft using the proposal ID. Activation requires a separate manual operation. Standalone MongoDB cannot commit both collections atomically. An interruption during acceptance may leave an accepting entry. Inspect the matching draft ID before recovery.

## Evidence and safety

- Factual calculations stay local. Weight (kg) and waist (inches) compare the latest two distances from target. US Navy circumference estimates use the existing base-10 equations in backend/src/utils/bodyComposition.ts with height converted from cm to inches, waist minus neck for men or waist plus hip minus neck for women. Estimates and user-reported values remain separate. Measurement error and population differences limit interpretation.
- Strength uses Phase 06 lifetime profiles for the requested exercise or six recent exercises, up to three comparison groups each. Reports include records and five daily peaks. Last-pair changes cannot establish a plateau. The existing analytics scan limit still applies.
- Week starts Monday in profile time. Month is calendar month to date. Other recent summaries sample at most 100 performed sessions in 32 days. Phase 06 muscle attribution counts primary and secondary working sets separately with catalog fallback. A zero count prompts review, not a diagnosis. Program summaries use the first slot option. Effort and rest use observed values. Recent discomfort blocks workout planning and recovery coaching. The coach cannot clear someone for exercise.
- The AI selects two actions from reviewed guidance and server-generated options. Numerical findings come from GymTracker. Personal notes, raw profile text, owner IDs and custom names are excluded. Untrusted responses must contain valid distinct indices. No provider prose or invented citations can be displayed. Missing or invalid generations fall back to recorded facts and reviewed knowledge, or a 503 for proposals. Account deletion removes entries and owner reservations.

## Initial retrieval

An exact question-to-topic map returns one or two code-reviewed summaries and their citation metadata. No web ingestion, embeddings or separate document collection. Adding knowledge requires source review, a catalog edit and fixture updates. Unknown topics fail closed. This deliberately trades open-ended retrieval for predictable coverage. Publication dates use month precision.

| Scope | Primary reference |
| --- | --- |
| Strength, hypertrophy, exercise order, frequency, volume and progression | [ACSM position stand](https://pubmed.ncbi.nlm.nih.gov/19204579/) |
| Overload, fatigue and recovery | [ECSS and ACSM consensus](https://pubmed.ncbi.nlm.nih.gov/23247672/) |
| Sleep | [AASM and SRS consensus](https://pubmed.ncbi.nlm.nih.gov/26039963/) |
| Protein and training | [ISSN position stand](https://pubmed.ncbi.nlm.nih.gov/28642676/) |
| Fat loss and body composition | [ISSN position stand](https://pubmed.ncbi.nlm.nih.gov/28630601/) |
| Aerobic activity, strength and gradual progression | [WHO adult recommendations](https://www.who.int/publications/i/item/9789240015128) |

The fixture checks the leading citation for all 20 retrieval routes. This measures routing against a predefined mapping, not independent scientific validity. Two synthetic live selections using openai/gpt-oss-120b returned relevant protein and recovery guidance respectively (242 input + 97 output tokens in 1267 ms and 278 + 140 in 717 ms). These probes do not evaluate program quality or establish general reliability. The optional scripts/evaluate-coach.ts requires GT_COACH_EVAL=synthetic and a Groq key. Like the Phase 07 probe it uses no database and consumes real provider capacity outside the application counters.

## Limits and storage

- coachentries stores answers, pending claims and proposal state. A unique context digest covers owner, consent revision, question, evidence, choices, plan and references. Pending leases expire after two minutes. Completed history and same-context reuse last seven days. Owner/revision/date supports history. Expired entries are filtered before TTL cleanup.
- generationwindows stores timestamps and reservation IDs under the owner ID or shared key. Conditional atomic updates enforce five coach attempts per owner and 60 combined coach and workout attempts over a rolling 24 hours. A failed shared reservation releases its owner token. An interruption between writes can conservatively consume a slot. Records expire after 48 hours idle. Restarting the app does not reset reservations. Existing workout request throttles remain in place.
- Cached answers and deterministic calculations bypass inference. Provider failures after reservation count. Groq can impose lower capacity and 429s. The existing provider enforces a 30 second timeout, no retries and a conservative 81,920 input budget. Completion limits are 700 for guidance and 1,800 for plans. Successful answers include reported token usage and provider latency.
- Both new Mongoose collections are additive. Ensure indexes are built before traffic. No development record rewrite or data migration required. Roll back via the prior application revision with AI disabled until consent and budget compatibility are reviewed.

### Development provisioning

The V2 database connector disables automatic indexes. On a fresh development database, before starting the backend, run the following from backend after confirming the configured target is gymtracker_v2_dev. This idempotent command only creates the two models' declared indexes. Never drop existing indexes to resolve a conflict.

```sh
node --import tsx --input-type=module -e "import 'dotenv/config'; import mongoose from 'mongoose'; import connect from './src/config/db.ts'; import {Entry,Usage} from './src/services/coach/storage.ts'; await connect(); try { await Entry.createIndexes(); await Usage.createIndexes(); } finally { await mongoose.disconnect(); }"
```

## Recommendation and coaching regression
The [evaluation suite](12-AI-EVALS.md) checks all 36 questions, onboarding, inactive proposals and recommendation evidence. Numerical recommendations remain subject to the recorded-comparable policy.
