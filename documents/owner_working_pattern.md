# Owner working pattern — context notes

- **Recorded:** 2026-12-17 (owner-provided context, for future sessions)
- **Status:** Informational. This is **not** a fixed calculation rule; it explains why daily hours
  vary and why the app keeps the daily target flexible.

## What the company expects

- Contractual expectation: a **total of 9 hours per day**.
- Specified working window: **morning 9:00 to evening 6:00**.
- Working week: **5-day week**. The owner says they think in terms of a **5-day weekly average**,
  and often averages **10 hours** (sometimes 11, sometimes 9h 30m) even when the company does not
  require it.

## How the owner actually varies hours

Hours are **not uniform day to day**; the owner balances them across the week/month in different
ways, for example:

- Some periods: working **10, 11 or 12 hours** on most days (building a surplus / banking extra
  hours).
- Some weeks: keeping the **first 2 days exact at 8 hours** (e.g. exiting around 5) and then
  **making up / filling those hours on later days** (such as yesterday and today).

## Implications for the application

- Do **not** hardcode 9 hours or assume every day hits the same target.
- The daily target selector supports **7h–12h in 15-minute steps** (hours 7–12, minutes 00/15/30/45)
  in Dashboard, Exit-time calculator and Settings, so the flexible pattern can be reflected.
- Stored attendance is always preserved exactly as entered — the owner may work 8h one day and
  10–12h another; the app calculates averages/surplus over counted days according to the
  (still provisional, OPEN-1..10) policy object rather than rewriting individual days.
- Weekly/period views are the natural place to judge the 9h "5-day average" expectation; monthly
  and custom date ranges in Attendance/Calendar/Analytics support this.
- Any future feature around "weekly average expectation" or "company expected 9h/day vs 9:00–18:00
  window" should treat the values above as owner-provided defaults to be confirmed, not invented
  rules.
