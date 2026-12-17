# design.md — UI/UX specification (Phase 3 baseline)

Status: **direction set**; to be completed with component inventory and page wireframes in Phase 3.
Desktop-first, responsive down to tablet/mobile widths. No runtime CDN assets.

## Direction

Premium, minimal, professional, data-focused. Calm surfaces, generous whitespace, one accent
colour, numbers aligned in a monospace tabular font. Inspiration: well-made personal finance
dashboards — not a marketing site. Light + dark themes, both first-class.

## Tokens

| Token | Light | Dark |
|---|---|---|
| `--bg` | `#F8FAFC` | `#1A1A1A` |
| `--surface` | `#FFFFFF` | `#232323` |
| `--surface-2` | `#F1F5F9` | `#2C2C2C` |
| `--border` | `#E2E8F0` | `#3A3A3A` |
| `--text` | `#0F172A` | `#F8FAFC` |
| `--text-muted` | `#64748B` | `#A1A1AA` |
| `--primary` | `#2563EB` | `#60A5FA` |
| `--success` | `#22C55E` | `#4ADE80` |
| `--danger` | `#DC2626` | `#F87171` |
| `--warning` | `#F59E0B` | `#FBBF24` |

- Radius: `sm 6px`, `md 10px`, `lg 14px`, `full 9999px`. Shadows: subtle elevation only on
  cards/popovers/drawer. Spacing scale 4/8/12/16/24/32/48. Max content width 1280px.
- Status badge colours are **not** in tokens — they come from `attendance_statuses.badge_bg_hex`
  and `badge_text_hex` via the API.
- Typography: **Inter** (UI), **JetBrains Mono** (durations, amounts, counts, DB values), with
  `font-variant-numeric: tabular-nums`. Fonts bundled locally (no Google Fonts at runtime).
- Theme stored in `localStorage` (`mw.theme`) + respects `prefers-color-scheme` when `system`.

## Navigation (left sidebar, collapsible on narrow screens)

1. Overview Dashboard
2. Attendance Calendar
3. Attendance Intelligence (analytics · leave planner · exit calculator)
4. Expense Intelligence (ledger · budgets · analytics)
5. Data Management (historical loader · import history · exports)
6. Database Inspector
7. Settings & Maintenance

Top bar: current page title, month/year selector where relevant, theme toggle, account menu (logout).

## Page specifications (summary)

- **Dashboard:** KPI row (Today status, Month average vs target, Surplus/deficit, Month spend,
  Budget status); warnings strip (data-quality flags, missing values); recent activity; leave
  simulation summary. Every average shows its denominator ("avg over 18 counted days").
- **Calendar:** month grid, each cell → date number, status badge + label, combined floor, total
  span, daily expense total; color-coded lightly by status from DB colours; "today" ring; keyboard
  arrow navigation. Click → **Day Drawer** (right side sheet): attendance summary, floor breakdown
  bar, break, check-in/out (or "not recorded"), status, remarks, discrepancy flags, punch list (if
  any), expenses for the day with quick add, "Edit attendance" button.
- **Attendance Intelligence:** target selector (9h / 9h30 / 10h) and basis toggle (Combined Floor /
  Total Span); period tabs (week/month/year); charts (Recharts) for daily achieved vs target, break
  trend, status distribution; leave planner panel (simulate k leaves → projected avg, required
  daily, max leave, policy note "provisional" until confirmed); exit-time calculator card
  (check-in time, target, break, basis → required exit `HH:MM:SS` with explanation).
- **Expense Intelligence:** summary cards (month spend, budgets remaining, savings/investments),
  ledger table (TanStack Table v8: filter/search/sort/paginate, date range, category, type,
  method), add/edit dialogs (React Hook Form + Zod, amount entered in ₹ and converted to paise
  without float error — string parsing), budget management grid (category × month), charts:
  category donut, need vs want, payment method, budget vs actual, office vs non-office spend.
- **Data Management:** one-time historical loader (choose local source file → preview counts and
  validation errors → confirm → report); batch history table from `import_batches`; manual
  attendance entry.
- **Database Inspector:** read-only. Table list with row counts → tabs: Columns, Constraints &
  Indexes, Triggers, Rows (filter builder with allow-listed columns/operators, pagination). Banner
  "Read-only — no SQL execution". Sensitive columns hidden.
- **Settings & Maintenance:** profile & password, target hours, calculation basis, leave policy
  flags (marked provisional until answered), default currency, theme; backup now + history table
  (date/size/status) + verify; restore flow (select verified backup → confirm dialog typing
  `RESTORE` → safety backup → restore → result); app info (version, DB path, row counts).

## Component inventory (shadcn/ui foundation)

Button, Input, NumberInput (paise-aware), Select, Combobox, Label, FormField, Dialog, AlertDialog
(confirmations incl. delete), Sheet/Drawer, Card, Stat/KPI card, Badge (status variant reads DB
colours), Table + DataTable (TanStack v8), Tabs, Tooltip, Toast/Sonner, Skeleton, EmptyState,
ErrorState, ProgressBar (budget), CalendarGrid (custom), ChartCard.

## States & accessibility

Every async view: loading skeleton, empty state with one clear action, error state with retry.
Focus-visible rings everywhere; dialogs trap focus and close on Esc; drawer returns focus to the
trigger; colour is never the only signal (badge label text always present); contrast ≥ 4.5:1;
tables have captions/aria-sort. Forms announce errors via `aria-describedby` and inline text.

## Responsive

≥ 1024 px: sidebar + multi-column grids. 768–1023 px: icon sidebar, 2-column KPI. < 768 px:
bottom nav or drawer sidebar, single column, tables scroll horizontally, calendar cells shrink to
status dot + duration. Drawers become full-height sheets.
