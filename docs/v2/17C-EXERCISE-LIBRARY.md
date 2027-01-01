# Phase 17C — Exercise library and tracking accuracy

Review branch `feature/v2-phase17c-exercise-library` from `develop/v2` at `a2327db`. Implementation approved at `f627596`. Development closure requires green pull request and merged-branch checks, matching Git tips and the integrity checks below.

## Library audit

Reviewed the 138 shared movements against all [150 Phase 17A candidates](17C-candidates.csv). All 288 slugs and normalized display names are unique. The catalog has 208 strength, 50 calisthenics, 14 cardio and 16 mobility entries. There are 78 per-side movements and 26 equipment types.

- The original catalog lacked explicit Smith, trap bar, landmine, plate-loaded and selectorized categories. The expansion includes 11 Smith, 11 plate-loaded and 10 selectorized movements. Existing generic machines keep their identity because the original apparatus is unknown.
- Distinct entries cover equipment, grip, range and assistance changes. A dumbbell step-up differs from the existing bodyweight step-up. A weighted pull-up is also loggable through the older pull-up's added-load field. Both paths remain available. Their histories remain separate.
- Hanging leg raises, hanging knee raises and the tuck L-sit now include hip flexors. Illustrations use the existing muscle renderer. The new front raise uses shoulder flexion.
- All entries have instructions, aliases and tracking metadata. 196 have alternatives. The original substitution links remain available, including links requiring different measurements. New links use matching movement, primary focus, category, tracking and side configuration. A substitution never converts a recorded load.
- Search accepts multiple terms in any order, including `smith rdl`, `db bench`, `bb`, `kb`, `ohp` and `hex bar`. Exact names take priority within a results page. Category and movement filters complement muscle, equipment, difficulty and measurement.

## What to check in Active Workout

| Case | Expected behavior |
|---|---|
| Two 10 kg dumbbells for eight bench reps | Enter 10 per hand. Two implements produce 160 kg × reps. Change implement count or select total in set options. |
| Step-up with those weights for eight left and six right | Separate counts produce 280 kg × reps. Equal counts entered once apply to each side. |
| Barbell bench | Enter bar plus plates. A change of equipment starts a separate history. |
| Smith squat | Choose the device in exercise options before logging. In set options use total load or plates per side. At 20 kg per side and a known 7 kg start, eight reps give 376 kg × reps. Unknown start leaves volume unavailable. Unilateral Smith uses total. |
| Stack, cable and plate-loaded | Use the indicated resistance or the total plates on working levers. Use a stable setup ID for comparable records. Different pulleys, devices and lever setups may differ even at equal readings. |
| Weighted or assisted pull-up | Added load excludes body mass. Assistance is recorded separately and earns no lifted volume. A lower assistance level at equal reps is better on the same setup. |
| Incline hike | Record seconds and kilometres. Speed in km/h and incline in percent stay in set options. |

Comparable records retain slug, equipment, setup, tracking mode, side, load basis, implement count and band. Legacy ambiguous dumbbell readings remain historical. AI gets the planned movement metadata, compatible in-plan references and load convention within the existing request. Historical measurements still require compatible evidence. No additional provider requests, consent changes or new dependencies.

## Data and offline verification

On 1 January 2027, restored a development archive into a temporary MongoDB instance. Compared ordered BSON digests and counts across 13 collections. Two slug-based seed passes preserved all original IDs. Rechecked the archive against the source before updating only the shared exercise collection in a development transaction. Verified 138 matches, 150 inserts, 288 final entries and unchanged digests for the other 12 collections, including the existing workout. The local archive is outside Git and contains private development data.

The API retains its bounded page size. The client collects every page for the owner, verifies the count and distinct slugs, then writes the complete snapshot. A failed page can fall back to the previous complete snapshot. A test with 289 entries exercised page failure, offline aliases, alternatives and account switching. The browser journey exercised offline workout search, drafts, reload, replay and selecting the exact bench press in the plan builder.

## Integration verification

Compare the merged tree with the reviewed feature tip and confirm local and remote `develop/v2` resolve to the same commit. Check both hosted workflows on the merge. Restore the pre-expansion archive only into an isolated database. Compare permanent slug-to-ID mappings for all 138 originals, all 288 shared entries against the seed and the other 12 collection digests against the archive. Investigate any differences before closing. Integration requires no further seed or historical rewrite.

## Local checks

Backend build and 1,487 tests across 82 files passed. The 680 AI regression tests overlap with that suite. Frontend lint, build, 19 tests and the Chromium end-to-end journey passed. Checks used an isolated copy of the feature files and temporary MongoDB. Hosted results are recorded in [GitHub Actions](https://github.com/vivekchanne06-web/GymTracker/actions). No live model evaluation.

### Catalog benchmark

| Local measurement | 138 entries | 288 entries |
|---|---:|---:|
| Full retrieval, median / p95 | 4.04 / 5.22 ms | 10.32 / 11.67 ms |
| Full result JSON | 83,062 bytes | 201,330 bytes |
| Search for bench, median / p95 | 1.98 / 2.33 ms | 2.65 / 3.36 ms |
| Bench results | 4 | 10 |

The baseline used the original service at `a2327db` and the original seed. The expanded service fetched two pages. Each local MongoDB measurement used five warmups and 30 measured calls. Network transit and browser paint are excluded. The expanded in-memory picker filter for `smith rdl` took 0.105 ms median and 0.202 ms p95 across 200 runs in Node. Cold retrieval costs more. The workout picker reuses a complete, owner-specific snapshot for up to five minutes.

## Provisional rating and limits

The local assessment is **77.75/100**, up from 73.25 after 17B and 57.5 at the original audit. Using the original weights, catalog coverage moves from 5 to 8 out of 10 (+3 points), workout tracking from 8.5 to 9 (+0.75), offline support from 8 to 8.5 (+0.25) and AI from 6 to 6.5 (+0.5). Other dimensions stay unchanged. This is an engineering estimate. No usability panel or independent rescore was conducted.

- Users must supply a consistent device ID and known starting resistance. Plate and stack volume represents logged resistance, without mechanical calibration. Old ambiguous readings cannot be reconstructed. Reusing a device ID across machines can mix incompatible readings. Weighted variants and their older added-load equivalents have separate histories. Symmetric per-side entries assume equal effort and cannot establish an actual left/right difference.
- The first full snapshot needs a successful connection. Offline history can be unavailable. Selection and instructions use cached data. Per-account catalog refresh and local storage depend on browser availability.
- Movement-level illustrations reuse muscle maps. Some entries share cues or lack a suitable alternative. Physical phones, real gym hardware, screen readers, live AI and production readiness remain unverified.
