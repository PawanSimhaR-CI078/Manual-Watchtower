# ADR 0003 — Unresolved policy decisions (need owner approval)

- **Date:** 2026-12-17
- **Status:** **OPEN — awaiting owner answers** (blocks Phase 1.3 and policy-dependent calculations)
- **Applies to:** average calculations, surplus/deficit, leave planner, projections, exit calculator

Nothing below is guessed in code. Until each item is answered, any policy-dependent result must be
returned/displayed with a "provisional policy" marker, and the provisional values live in one
configurable object — not scattered through the code.

| ID | Decision needed | Why it matters | Options (pick one) | Provisional default in use |
|---|---|---|---|---|
| OPEN-1 | Does a **Paid leave** day earn target-hour credit (e.g. 9h/9h30/10h)? | Changes achieved total and whether leave "costs" average | A. Full target credit · B. No credit | B (no credit) |
| OPEN-2 | If credited, does the paid-leave day also count in the average denominator? | Credit with denominator = neutral; credit without denominator = boost | A. Counts in denominator · B. Credited but excluded | B (excluded) |
| OPEN-3 | Are **Weekly off** days excluded from the average denominator? | Off days otherwise lower the average | A. Exclude · B. Include as 0 | A (exclude) |
| OPEN-4 | Are **Holiday** and **Holiday + weekly off** days excluded from the denominator, or credited like OPEN-1? | Same effect as OPEN-1/3 for 1 Nov 2026 | A. Exclude · B. Credit target and count · C. Credit and exclude | A (exclude) |
| OPEN-5 | Definition of **surplus/deficit**: (a) Σ(daily achieved − target) over counted days, or (b) (average − target) × counted days | Headline dashboard number and leave planner output | A. Sum of daily differences · B. Average gap × days | A |
| OPEN-6 | Do **Missing punch** and **Not logged** days enter the denominator (as 0 achieved) or get excluded? | 3 Nov (missing punch) and 20 Oct (not logged) affect the monthly average | A. Count as 0 · B. Exclude and report separately | B |
| OPEN-7 | For an **Attendance** day where the chosen measure is `—` (e.g. Total Span missing on a worked day): count as 0s or drop the day from that metric? | Affects Total Span basis average | A. Count as 0 · B. Drop day from that metric + flag | B |
| OPEN-8 | Definition of **"maximum leave possible"**: max paid leaves so projected average ≥ target, or so total surplus ≥ 0? | Leave planner headline | A. Keep projected average ≥ target · B. Keep surplus ≥ 0 | A |
| OPEN-9 | Projection denominator: average over counted days so far, or over all applicable days in the month? And should future remaining days assume the current average or the target? | Projected month-end average, required daily duration | A. Counted days so far + remaining days at required rate · B. All month days | A, remaining days at required rate |
| OPEN-10 | Which weekday(s) are the weekly off, and is there a fixed holiday list? | Computing "remaining working days" for projections/leave planning | A. Derive from observed `WEEKLY_OFF` rows (Sat+Sun observed) · B. Owner-configured weekday set + holiday list | A (derive from data; no hardcoded holiday calendar) |

## Data observations relevant to the decisions (from the 58-record dataset)

- 37 Attendance, 1 Attendance – missing punch, 3 Paid leave, 15 Weekly off, 1 Holiday + weekly
  off, 1 Not logged. No standalone `Holiday` row appears in this range.
- Observed weekly offs: every Saturday and Sunday in the range.
- December 2026 (1–16): 12 Attendance, 4 Weekly off; no paid leave or missing punch yet. These
  are observations for review, not hardcoded rules — the planner computes everything at runtime.
- All 37 worked days have `combined = floor_2 + floor_1` and `span = combined + break` exactly.

## What the owner needs to send back

Answers in the form `OPEN-1=A, OPEN-2=B, ...` (or free text). Once recorded here and in
`documents/business_rules.md`, the provisional markers are removed and the policy becomes part of
the tested business rules.
