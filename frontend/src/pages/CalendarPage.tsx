import { type ReactNode, useEffect, useState } from "react";
import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Hourglass,
  LogIn,
  LogOut,
  Plus,
  Timer,
  Trash2,
} from "lucide-react";
import { api } from "../api";
import { Card, Empty, ErrorBox, PageHeader, Spinner } from "../components/ui";
import { fmtDuration, fmtMoney, MONTHS, todayIso, WEEKDAYS } from "../lib/format";

type Mode = "year" | "month" | "day";

interface CalEvent {
  event_id: number;
  event_date: string;
  title: string;
  event_time: string | null;
  notes: string | null;
}

interface Cell {
  iso: string;
  day: number;
  inMonth: boolean;
}

function iso(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function parseIso(s: string): { y: number; m: number; d: number } {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}

function addDays(s: string, delta: number): string {
  const { y, m, d } = parseIso(s);
  const t = new Date(y, m - 1, d + delta);
  return iso(t.getFullYear(), t.getMonth() + 1, t.getDate());
}

function longDate(s: string): string {
  const { y, m, d } = parseIso(s);
  const wd = WEEKDAYS[(new Date(y, m - 1, d).getDay() + 6) % 7];
  return `${wd}, ${d} ${MONTHS[m - 1]} ${y}`;
}

// Monday-first 6-week grid; always 42 cells so the layout never jumps.
function monthCells(y: number, m: number): Cell[] {
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const t = new Date(y, m - 1, 1 - offset + i);
    return {
      iso: iso(t.getFullYear(), t.getMonth() + 1, t.getDate()),
      day: t.getDate(),
      inMonth: t.getMonth() === m - 1,
    };
  });
}

const tabClass = (active: boolean) =>
  `inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-medium transition-all duration-200 active:scale-95 ${
    active
      ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25"
      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
  }`;

function Tile({
  label,
  value,
  icon,
  big = false,
  className = "",
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  big?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 ${className}`}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
        {icon}
        {label}
      </div>
      <div
        className={`mt-1.5 font-semibold tabular-nums ${big ? "text-3xl sm:text-4xl" : "text-xl sm:text-2xl"}`}
      >
        {value}
      </div>
    </div>
  );
}

export function CalendarPage() {
  const today = todayIso();
  const [mode, setMode] = useState<Mode>("month");
  const [cursor, setCursor] = useState(today);
  const [monthData, setMonthData] = useState<any>(null);
  const [yearEvents, setYearEvents] = useState<CalEvent[]>([]);
  const [dayExpenses, setDayExpenses] = useState<any[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ title: "", time: "", notes: "" });
  const [saving, setSaving] = useState(false);
  const { y, m } = parseIso(cursor);

  useEffect(() => {
    api.get("/settings").then((s) => setCurrency(s.default_currency)).catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    setError("");
    setLoading(true);
    if (mode === "year") {
      api
        .get(`/calendar/events?from=${y}-01-01&to=${y}-12-31`)
        .then((evs) => !cancelled && setYearEvents(evs))
        .catch((e) => !cancelled && setError(e.message))
        .finally(() => !cancelled && setLoading(false));
    } else if (mode === "month") {
      api
        .get(`/calendar?year=${y}&month=${m}`)
        .then((d) => !cancelled && setMonthData(d))
        .catch((e) => !cancelled && setError(e.message))
        .finally(() => !cancelled && setLoading(false));
    } else {
      Promise.all([
        api.get(`/calendar?year=${y}&month=${m}`),
        api.get(`/expenses?from=${cursor}&to=${cursor}&page_size=100`),
      ])
        .then(([cal, exp]) => {
          if (cancelled) return;
          setMonthData(cal);
          setDayExpenses(exp.items);
        })
        .catch((e) => !cancelled && setError(e.message))
        .finally(() => !cancelled && setLoading(false));
    }
    return () => {
      cancelled = true;
    };
  }, [mode, cursor, y, m]);

  const dayInfo = monthData?.days?.find((d: any) => d.date === cursor) ?? null;
  const dayEvents: CalEvent[] = dayInfo?.events ?? [];
  const viewKey =
    mode === "day" ? `day-${cursor}` : mode === "month" ? `month-${y}-${m}` : `year-${y}`;

  function openDay(date: string) {
    setCursor(date);
    setMode("day");
  }

  function updateEvents(date: string, fn: (evs: CalEvent[]) => CalEvent[]) {
    setMonthData((prev: any) =>
      prev
        ? {
            ...prev,
            days: prev.days.map((d: any) =>
              d.date === date ? { ...d, events: fn(d.events) } : d
            ),
          }
        : prev
    );
  }

  async function addEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const ev: CalEvent = await api.post("/calendar/events", {
        event_date: cursor,
        title: form.title.trim(),
        event_time: form.time || null,
        notes: form.notes.trim() || null,
      });
      updateEvents(cursor, (evs) => [...evs, ev]);
      setForm({ title: "", time: "", notes: "" });
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeEvent(ev: CalEvent) {
    if (!window.confirm(`Delete event “${ev.title}”?`)) return;
    try {
      await api.delete(`/calendar/events/${ev.event_id}`);
      updateEvents(ev.event_date, (evs) => evs.filter((x) => x.event_id !== ev.event_id));
    } catch (e: any) {
      setError(e.message);
    }
  }

  // ---------- Year view ----------
  function renderYear() {
    if (loading && yearEvents.length === 0) return <Spinner />;
    const countByMonth = (month: number) =>
      yearEvents.filter((ev) => parseIso(ev.event_date).m === month).length;
    return (
      <div>
        <div className="mb-4 flex items-center justify-center gap-3">
          <button
            className="btn-ghost !px-2 !py-1"
            onClick={() => setCursor(iso(y - 1, m, 1))}
            aria-label="Previous year"
          >
            <ChevronLeft size={16} />
          </button>
          <span className="min-w-24 text-center text-lg font-semibold tabular-nums">{y}</span>
          <button
            className="btn-ghost !px-2 !py-1"
            onClick={() => setCursor(iso(y + 1, m, 1))}
            aria-label="Next year"
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {MONTHS.map((name, i) => {
            const n = countByMonth(i + 1);
            return (
              <button
                key={name}
                onClick={() => {
                  setCursor(iso(y, i + 1, 1));
                  setMode("month");
                }}
                aria-label={`Open ${name} ${y}`}
                className="rounded-xl border border-slate-200 bg-white p-3 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50/40 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-indigo-950/20"
              >
                <div className="mb-2 flex items-baseline justify-between">
                  <span className="text-sm font-semibold">{name}</span>
                  {n > 0 && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {n} event{n === 1 ? "" : "s"}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-7 gap-y-0.5 text-center text-[10px]">
                  {WEEKDAYS.map((w) => (
                    <span key={w} className="font-medium text-slate-400 dark:text-slate-600">
                      {w[0]}
                    </span>
                  ))}
                  {monthCells(y, i + 1).map((c) => (
                    <span
                      key={c.iso}
                      className={`flex h-5 items-center justify-center rounded-full tabular-nums ${
                        c.iso === today
                          ? "bg-indigo-600 font-semibold text-white"
                          : c.inMonth
                            ? "text-slate-700 dark:text-slate-300"
                            : "text-slate-300 dark:text-slate-700"
                      }`}
                    >
                      {c.day}
                    </span>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- Month view ----------
  function renderMonth() {
    if (loading && !monthData) return <Spinner />;
    const cells = monthCells(y, m);
    const byDate: Record<string, any> = {};
    for (const d of monthData?.days ?? []) byDate[d.date] = d;
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <button
            onClick={() => setMode("year")}
            className="rounded-lg text-base font-semibold tracking-tight hover:text-indigo-600 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none"
            title="Browse all months"
          >
            {MONTHS[m - 1]} {y}
          </button>
          <span className="text-sm text-slate-500 dark:text-slate-400">
            Total spend{" "}
            <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">
              {fmtMoney(monthData?.total_expense_minor ?? 0, currency)}
            </span>
          </span>
        </div>
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/40">
          {WEEKDAYS.map((w) => (
            <div
              key={w}
              className="px-1 py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((c) => {
            const info = byDate[c.iso];
            const isToday = c.iso === today;
            const events = info?.events ?? [];
            return (
              <button
                key={c.iso}
                onClick={() => openDay(c.iso)}
                aria-label={`Open ${longDate(c.iso)}`}
                className={`flex min-h-16 flex-col items-start gap-1 border-r border-b border-slate-100 p-1.5 text-left transition-colors last:border-r-0 hover:bg-indigo-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 focus-visible:outline-none sm:min-h-24 sm:p-2 dark:border-slate-800 dark:hover:bg-indigo-950/30 ${
                  c.inMonth
                    ? ""
                    : "bg-slate-50/70 text-slate-400 dark:bg-slate-950/40 dark:text-slate-600"
                } ${isToday ? "bg-indigo-50/50 dark:bg-indigo-950/20" : ""}`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                    isToday
                      ? "bg-indigo-600 text-white"
                      : c.inMonth
                        ? "text-slate-700 dark:text-slate-200"
                        : "text-slate-400 dark:text-slate-600"
                  }`}
                >
                  {c.day}
                </span>
                {info?.attendance && (
                  <span
                    className="max-w-full truncate rounded px-1 py-0.5 text-[9px] font-medium leading-tight"
                    style={{
                      background: info.attendance.status.badge_bg_hex,
                      color: info.attendance.status.badge_text_hex,
                    }}
                  >
                    {info.attendance.status.display_label}
                  </span>
                )}
                {info?.expense?.total_minor > 0 && (
                  <span className="text-[10px] font-medium tabular-nums text-rose-600 dark:text-rose-400">
                    {fmtMoney(info.expense.total_minor, currency)}
                  </span>
                )}
                {events.length > 0 && (
                  <span className="mt-auto flex items-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                      {events.length}
                    </span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------- Day view ----------
  function renderDay() {
    if (loading && !monthData) return <Spinner />;
    const { y: dy, m: dm, d: dd } = parseIso(cursor);
    const fullWeekday = new Date(dy, dm - 1, dd).toLocaleDateString("en-IN", { weekday: "long" });
    const windowDays = Array.from({ length: 7 }, (_, i) => addDays(cursor, i - 3));
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-3 py-4 shadow-sm sm:px-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 text-center">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
              {fullWeekday}
            </div>
            <div className="mt-1 flex flex-wrap items-baseline justify-center gap-x-2">
              <span className="text-5xl font-semibold leading-none tracking-tight tabular-nums">
                {dd}
              </span>
              <span className="text-2xl font-medium text-slate-500 dark:text-slate-400">
                {MONTHS[dm - 1]}
              </span>
              <span className="text-sm font-medium text-slate-400">{dy}</span>
            </div>
            {cursor === today && (
              <span className="mt-2 inline-block rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                Today
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCursor(addDays(cursor, -1))}
              className="day-nav"
              aria-label="Previous day"
            >
              <ChevronLeft size={18} />
            </button>
            <div className="flex min-w-0 flex-1 justify-center gap-1 overflow-x-auto py-1">
              {windowDays.map((d) => {
                const p = parseIso(d);
                const wd = WEEKDAYS[(new Date(p.y, p.m - 1, p.d).getDay() + 6) % 7];
                const selected = d === cursor;
                const isToday = d === today;
                return (
                  <button
                    key={d}
                    onClick={() => setCursor(d)}
                    aria-label={longDate(d)}
                    aria-current={selected ? "date" : undefined}
                    className={`flex shrink-0 flex-col items-center rounded-2xl px-2.5 py-1.5 text-center transition-all duration-200 sm:px-3 ${
                      selected
                        ? "scale-105 bg-indigo-600 text-white shadow-lg shadow-indigo-600/25"
                        : "text-slate-500 hover:bg-indigo-50 hover:text-indigo-700 active:scale-95 dark:text-slate-400 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
                    }`}
                  >
                    <span className="text-[10px] font-medium uppercase tracking-wide opacity-70">
                      {wd}
                    </span>
                    <span className="text-base font-semibold tabular-nums sm:text-lg">{p.d}</span>
                    <span
                      className={`mt-0.5 h-1 w-1 rounded-full ${
                        isToday ? (selected ? "bg-white" : "bg-indigo-500") : "bg-transparent"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setCursor(addDays(cursor, 1))}
              className="day-nav"
              aria-label="Next day"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {(() => {
          const att = dayInfo?.attendance;
          return (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="col-span-2 flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    Status
                  </div>
                  {att ? (
                    <span
                      className="mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
                      style={{
                        background: att.status.badge_bg_hex,
                        color: att.status.badge_text_hex,
                      }}
                    >
                      {att.status.display_label}
                    </span>
                  ) : (
                    <div className="mt-1.5 text-sm text-slate-400">No attendance recorded</div>
                  )}
                </div>
                <CalendarCheck className="text-slate-300 dark:text-slate-700" size={22} />
              </div>
              <Tile
                icon={<LogIn size={13} />}
                label="Check-in"
                value={att?.first_check_in ?? "—"}
              />
              <Tile
                icon={<LogOut size={13} />}
                label="Check-out"
                value={att?.last_check_out ?? "—"}
              />
              <Tile
                className="col-span-2"
                icon={<Timer size={13} />}
                label="Combined floor (total)"
                value={fmtDuration(att?.combined_floor_seconds)}
                big
              />
              <Tile
                icon={<Hourglass size={13} />}
                label="Total span"
                value={fmtDuration(att?.total_span_seconds)}
              />
              <Tile
                icon={<Coffee size={13} />}
                label="Break / outside"
                value={fmtDuration(att?.break_outside_seconds)}
              />
            </div>
          );
        })()}

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Expenses</h2>
              <span className="text-sm font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                {fmtMoney(
                  dayExpenses.reduce((sum, e) => sum + e.amount_minor, 0),
                  currency
                )}
              </span>
            </div>
            {dayExpenses.length === 0 ? (
              <Empty>No expenses on this day.</Empty>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {dayExpenses.map((e) => (
                  <li key={e.expense_id} className="flex items-center gap-3 py-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ background: e.category_color_hex }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{e.title}</div>
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {e.category_name} · {e.payment_method_name}
                        {e.notes ? ` · ${e.notes}` : ""}
                      </div>
                    </div>
                    <span className="text-sm font-medium tabular-nums">
                      {fmtMoney(e.amount_minor, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="mb-3 text-sm font-semibold">Events</h2>
            <form onSubmit={addEvent} className="mb-4 space-y-2">
              <input
                className="input"
                placeholder="What's happening?"
                value={form.title}
                maxLength={120}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                aria-label="Event title"
              />
              <div className="flex gap-2">
                <input
                  type="time"
                  className="input w-32"
                  value={form.time}
                  onChange={(e) => setForm({ ...form, time: e.target.value })}
                  aria-label="Event time (optional)"
                />
                <input
                  className="input flex-1"
                  placeholder="Note (optional)"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  aria-label="Event note"
                />
                <button
                  type="submit"
                  className="btn-primary !px-3"
                  disabled={saving || !form.title.trim()}
                  aria-label="Add event"
                >
                  <Plus size={16} />
                </button>
              </div>
            </form>
            {dayEvents.length === 0 ? (
              <Empty>Nothing planned. Add an event above.</Empty>
            ) : (
              <ul className="space-y-1.5">
                {dayEvents.map((ev) => (
                  <li
                    key={ev.event_id}
                    className="group flex items-start gap-2.5 rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800"
                  >
                    {ev.event_time ? (
                      <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-indigo-50 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                        <Clock size={11} />
                        {ev.event_time}
                      </span>
                    ) : (
                      <span className="mt-0.5 h-2 w-2 rounded-full bg-indigo-400" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{ev.title}</div>
                      {ev.notes && (
                        <div className="text-xs text-slate-500 dark:text-slate-400">{ev.notes}</div>
                      )}
                    </div>
                    <button
                      onClick={() => removeEvent(ev)}
                      className="rounded p-1 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-rose-50 hover:text-rose-600 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:outline-none dark:hover:bg-rose-950/40"
                      aria-label={`Delete event ${ev.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle="Attendance, spend and your own events in one place"
        actions={
          <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <button className={tabClass(mode === "year")} onClick={() => setMode("year")}>
              <CalendarRange size={15} /> Year
            </button>
            <button className={tabClass(mode === "month")} onClick={() => setMode("month")}>
              <CalendarDays size={15} /> Month
            </button>
            <button
              className={tabClass(mode === "day" && cursor === today)}
              onClick={() => {
                setCursor(today);
                setMode("day");
              }}
            >
              <CalendarCheck size={15} /> Today
            </button>
          </div>
        }
      />
      <ErrorBox message={error} />
      <div key={viewKey} className="view-enter">
        {mode === "year" ? renderYear() : mode === "month" ? renderMonth() : renderDay()}
      </div>
    </div>
  );
}
