# Phase 13 | Frontend integration

## Audit and integration matrix

Baseline 5dacb80 includes ebc2364. Both npm locks present. React Router already splits routes. Keep Axios, native dialog, Recharts, journal drafts, timer and existing history. Replace the PIN gate, seven-link overflow navigation, green theme overrides and numbered-day management. The single-user draft keys need account isolation. Small calendar buttons and oversized desktop headings need attention.

| Screen | /api/v1 contract |
| --- | --- |
| Welcome | auth/session, auth/google, auth/logout |
| Setup | onboarding, onboarding/complete, body-measurements, ai/consent |
| Today | dashboard, calendar, workouts/skip |
| Plan | workout-plans/programs, schedule/current and next, workout-templates |
| Library | exercises, alternatives, previous, progress, custom-exercises |
| Workout | workouts/start, active, session actions, exercises, sets, cardio, ai/recommendations |
| Completion | workout-history, summary, workouts/:id/feedback |
| Progress | analytics/workouts, muscle-groups, cardio, personal-records |
| Coach | ai/coach/questions, quota, answers, history/:question, proposals and decision |
| Profile | profile, preferences, auth/sessions, logout-all, account |
| Measurements | body-measurements, body-analytics/progress and composition |

No discrete occurrence reschedule endpoint, global Coach transcript, editable proposal endpoint or synchronized timer controls. Use schedule edits, per-question history, accepted inactive draft edits and device-local countdowns respectively.

## Checklist

01 audit in progress. 02–24 pending.
