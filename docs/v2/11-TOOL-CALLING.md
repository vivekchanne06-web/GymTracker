# Phase 11 — Controlled tool evaluation

Keep direct retrieval. In two paired synthetic recovery trials a native tool selected identical actions at higher cost. This experiment cannot establish equivalence for other questions. No runtime flag, endpoint, migration or MCP server ships.

## Audit at 9ef5285

- Coach context already routes measurements, goals, program, exercise visibility, workload, overlapping muscle exposure and feedback. Neglect questions already see planned work and exposure. Attendance and factual calculations need no model. The strength view samples up to six exercises and five recent peaks per profile. Older detail can be missing. Use the existing exercise filter and paginated history for drill-down.
- Recommendations already consume bounded recent working sets, lifetime groups, progression constraints and feedback. History and outcomes describe previous suggestions, not necessarily performed work. Adding them as instructions would risk reinforcing old guidance. No new evidence of a need for private data retrieval emerged.
- Keep authenticated ownership, consent rechecks, private exercise filtering, cached guidance, semantic validation, history and explicit proposal acceptance in their current paths. Keep five coach generations per rolling day, six recommendation requests per hour and 60 shared generations per rolling day. No new client can request a tool.
- Only the second reviewed source for the recover question was tested for conditional omission. It is cheap to supply directly. Neither arm expands historical access. Future work should first measure missed history on labeled cases and compare a deterministic context change.

## Provider and boundaries

[Groq local functions](https://console.groq.com/docs/tool-use/local-tool-calling) accept JSON Schema parameters and return argument strings. A continuing chat can associate tool results by tool_call_id. [GPT-OSS 120B](https://console.groq.com/docs/tool-use/overview) supports local calls but not parallel calls. Serial rounds are possible. [Structured Outputs](https://console.groq.com/docs/structured-outputs) cannot accompany tools. The probe therefore sends the validated summary through a fresh strict coach request and validates both indices. Router text never enters the final prompt.

[Model limits](https://console.groq.com/docs/model/openai/gpt-oss-120b) are 131,072 context and 65,536 output tokens. [Published free limits](https://console.groq.com/docs/rate-limits) are 10 RPM, 100 RPD, 8K TPM and 200K TPD, subject to account settings. Application budgets do not guarantee provider capacity.

From backend run `node --import tsx scripts/evaluate-tools.ts` only with GT_TOOL_EVAL=synthetic and the existing V2 development configuration. This consumes four synthetic request slots and six shared reservations. Reservations precede inference and partial reservation failures conservatively consume capacity. No retries. Router and final SDK timeouts are 10 and 15 seconds respectively, excluding database setup. Router failure restores direct evidence. Invalid final selections fail the probe.

The sole function retrieve_fitness_knowledge accepts only recovery. One synchronous fixed lookup, 128 argument bytes, one validated versioned record up to 1,536 bytes. No recursion, free text input, private credentials in prompts or model-directed database access. Only the harness writes usage reservations. This CLI has no authenticated user context and must never be mounted as a route.

## Live synthetic results

| Scenario | Retrieval | Total input / output tokens | Calls | Model path ms | Ranked indices |
| --- | --- | --- | --- | --- | --- |
| Persistent fatigue, falling performance | Direct | 270 / 138 | 1 | 935 | 0, 2 |
| Same | Tool | 482 / 143 | 2 | 1265 | 0, 2 |
| Short sleep, stable performance | Direct | 265 / 110 | 1 | 697 | 0, 1 |
| Same | Tool | 472 / 167 | 2 | 925 | 0, 1 |

Timing includes routing through final validation after reservations, excluding HTTP and database overhead. Both arms put the sleep action first, then the recovery finding for fatigue or sleep finding for short sleep. Neither improved priority for falling performance. One necessary call and one unnecessary call against the scenario expectations, both with valid arguments. No independent quality rating. Router inputs were 212 and 207 tokens. Provider totals include schema and result. Their standalone UTF-8 proxies were 324 and 127 bytes respectively, not exact token counts. At the linked uncached list rates ($0.33/$0.71 per million input/output), the two direct requests total about $0.00035 versus $0.00054 assisted. These are estimates, not invoices.

MCP discovery and portability could help multiple trusted clients. Here one backend already owns the services. Introducing another permission boundary, deployment and maintenance burden has no demonstrated benefit.

## Phase 10 follow-up

Mapped retrieval returned 32/32 expected citations across 17 sources. These fixtures remain internally labeled. Obtain independent review of expected relevance and evidence interpretation. A batched NCBI ESummary lookup matched all 15 PubMed IDs to their intended publication subjects. This verifies bibliographic identity only. Two 2017 ISSN summaries supplied year only in the publication date field. No catalog content changed.
