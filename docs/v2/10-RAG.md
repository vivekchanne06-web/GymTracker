# Phase 10 — Grounded coaching

## Audit and scope

At b43eb8e the 31 questions included 20 model routes. Six summaries were mapped by hand. The first two topics won even when duplicated. Every proposal reused onboarding references. Every answer prompt repeated the summaries in knowledge and actions, with no selected-claim attribution. Phase 07 had numerical safeguards but no literature context.

The 36 questions now include effort, fuel, trends, safety and bodyweight progression. Eleven factual routes still skip inference. The new trends question explains interpretation generally. Existing measurement routes use personal records. The catalog contains 17 short original summaries. See [knowledge.ts](../../backend/src/services/coach/knowledge.ts) for publication dates, populations, study designs, links and limitations. Older ACSM examples describe loading conventions. The newer review informs growth guidance. A matched-volume comparison cannot rank push/pull/legs against upper/lower, and coach consensus cannot prescribe a deload schedule.

Consent and owner checks precede personal analytics. At most two distinct references enter a request. Coach sources are background. The additive guidance field binds only verbatim selected summaries to sourceId. Suggestions and logged analytics have separate fields. No model-written citation, diagnosis or free text is accepted. Proposals use split-specific evidence and exercise indices, subject to existing validation and explicit draft acceptance. A low count is a reason to consider a movement, never an automatic program change. Workout targets receive generalEvidence as untrusted JSON. Only personal set references can authorize loads. No embedding service, migration, billing or quota change.

## Evaluation

From backend run `node --import tsx scripts/evaluate-retrieval.ts`. The fixture freezes Phase 09 routes and includes two abstentions. Unsupported questions remain rejected at the API. Scores are micro precision over returned documents (up to two) and recall over 32 expected references across 17 positive cases.

| Method | Precision | Recall | Positive cases hit | Irrelevant |
|---|---:|---:|---:|---:|
| Phase 09 | 72.7% | 50% | 13 | 6 |
| Keyword overlap | 52% | 40.6% | 11 | 12 |
| Mapping with keyword fill | 94.1% | 100% | 17 | 2 |
| Curated routes | 100% | 100% | 17 | 0 |

Four new routes contribute to the gain. These are development fixtures, including inherited Phase 09 primary-source checks. New labels need independent domain review. The 32 exact bindings test attribution mechanics, not clinical correctness. With enumerated IDs and no uncovered fixture, semantic ranking has no demonstrated benefit. Revisit if open-ended queries or ambiguous IDs appear. No vector experiment or cost assumption.

Local p95 retrieval was 0.0011 ms at Phase 09 and 0.0028 ms in one updated run. Synthetic request preparation including retrieval took 0.0072 ms p95, excluding database and network. Timings vary by machine.

With GT_COACH_EVAL=synthetic run `node --import tsx scripts/evaluate-coach.ts` only on development. Two synthetic calls reserve shared and synthetic-owner quota. Groq openai/gpt-oss-120b reported the following input/output tokens and milliseconds.

| Case | Before | After |
|---|---|---|
| Protein | 242/112, 836 ms | 255/90, 822 ms |
| Recovery | 278/178, 631 ms | 273/112, 480 ms |

Both chose valid actions. Recovery selected sleep guidance but did not address every fatigue signal. Longer qualifications offset some prompt savings. Two samples cannot establish expected costs. Workout background adds input. Phase 12 should evaluate broader outcomes.

## Maintenance

1. Check the original publication, date, population and limitations. Use an original summary with its caveat under 240 characters combined. Never paste user data, instructions or entire papers.
2. Edit the typed records and routes. Remove retired routes before deleting a source. Update version and lastReviewed on review. Both the coach digest and workout prompt fingerprint include their relevant source content.
3. Run the evaluator, focused knowledge and coach tests, coverage and build. Obtain a second review of fixture changes against source abstracts. Duplicate records, invalid dates and unsupported domains fail catalog initialization.
4. Run the evaluator with `--links` for a paced reachability check. Inspect titles and identifiers manually, particularly on redirects, CAPTCHA or HTTP 203. Both WHO pages returned 200. PubMed returned 203 in the automated check. A non-200 is a review signal and does not prove removal.

## Phase 12 review
See [catalog regression findings](12-AI-EVALS.md) for the automated metadata audit, direct link status, substitution checks and remaining independent review.
