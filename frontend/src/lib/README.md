# frontend/src/lib/ — pure helpers

| Module | Responsibility |
|---|---|
| `format.ts` | Display/parse helpers: `fmtDuration`, `fmtMoney`, `parseMoneyToMinor`, `hmsToSeconds`, `secondsToHms`, `todayIso`, `monthKey`, `daysInMonth`, `WEEKDAYS`, `MONTHS` |

Money is integer minor units (paise), durations are integer seconds, and `null`/`undefined`
render as `—`. No React and no API calls, so the module is safe to reuse or unit test anywhere.
