import { useEffect, useState } from "react";
import { api } from "../api";
import { Card, Empty, ErrorBox, PageHeader, Spinner, Toggle } from "../components/ui";
import { fmtMoney, todayIso, fmtDuration } from "../lib/format";
import { WEEKDAYS, MONTHS } from "../lib/format";

export function CalendarPage() {
  const today = todayIso();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [view, setView] = useState<"month" | "week" | "day">("month");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");
  const [currency, setCurrency] = useState("INR");

  useEffect(() => {
    api.get("/settings").then((s) => setCurrency(s.default_currency)).catch(() => {});
  }, []);

  useEffect(() => {
    setError("");
    api.get(`/calendar?year=${year}&month=${month}&view=${view}`).then(setData).catch((e) => setError(e.message));
  }, [year, month, view]);

  function shift(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setYear(y);
    setMonth(m);
  }

  function setViewMode(v: "month" | "week" | "day") {
    setView(v);
  }

  // Compute week number from a date
  function getWeekNumber(d: Date): number {
    const target = new Date(d.valueOf());
    const day = target.getDay() || 7;
    target.setDate(target.getDate() - day + 1);
    const firstThursday = new Date(target.getFullYear(), 0, 4);
    const jan4 = new Date(firstThursday.getFullYear(), 0, 4);
    const hour = target.getTimezoneOffset() - jan4.getTimezoneOffset();
    target.setTime(target.getTime() - (hour * 60 * 1000 * 24) * (target.getDay() || 7) || 7);
    const firstMonday = new Date(target.getFullYear(), 0, 1 + (4 - target.getDay()) || 7);
    const roughDay = target.getTime() - firstMonday.getTime();
    const week = 1 + Math.floor(roughDay / 86400000 * 7) / 7;
    return week;
  }

  // Get the start of the week (Monday) for a given date
  function getWeekStart(d: Date): Date {
    const day = d.getDay() || 7;
    const target = new Date(d);
    target.setDate(target.getDate() - day + 1);
    return target;
  }

  function getDayDetails(dateStr: string) {
    const d = new Date(dateStr);
    return {
      day: d.getDate(),
      month: d.getMonth() + 1,
      year: d.getFullYear(),
      dayName: WEEKDAYS[d.getDay()],
      dateStr,
    };
  }

  // ---------- Month view ----------
  function renderMonthView() {
    if (!data) return <Spinner />;
    const mDays = data.days.length;
    const firstOfMonth = new Date(year, month - 1, 1);
    const lastOfMonth = new Date(year, month, 0);
    const startDate = new Date(firstOfMonth);
    startDate.setDate(1 - (firstOfMonth.getDay() || 7));
    const endDate = new Date(lastOfMonth);
    endDate.setDate(lastOfMonth.getDate() + (6 - (lastOfMonth.getDay() || 7)));

    const dates: string[] = [];
    for (let d = new Date(startDate); d <= endDate; d = new Date(d)) {
      dates.push(d.toISOString().split("T")[0]);
    }

    return (
      <Card>
        <div className="mb-3 flex items-center justify-between text-sm">
          <span className="text-slate-500">Month total spend</span>
          <span className="font-semibold tabular-nums">{fmtMoney(data.total_expense_minor, currency)}</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((d) => (
            <div key={d} className="pb-1 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">{d}</div>
          ))}
          {Array.from({ length: data.first_weekday }).map((_, i) => <div key={`b${i}`} />)}
          {data.days.map((d: any) => {
            const isToday = d.date === today;
            return (
              <div
                key={d.date}
                className={`min-h-[104px] rounded-lg border p-2 ${isToday ? "border-indigo-500 ring-2 ring-indigo-500/20" : "border-slate-200 dark:border-slate-800"} ${d.attendance ? "" : "bg-slate-50/60 dark:bg-slate-950/30"}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{d.day}</span>
                  {d.expense.count > 0 && <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{fmtMoney(d.expense.total_minor, currency)}</span>}
                </div>
                {d.attendance ? (
                  <div className="mt-1.5 space-y-1">
                    <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: d.attendance.status.badge_bg_hex, color: d.attendance.status.badge_text_hex }}>
                      {d.attendance.status.display_label}
                    </span>
                    {d.attendance.combined_floor_seconds !== null && (
                      <div className="text-[11px] tabular-nums text-slate-500">{fmtDuration(d.attendance.combined_floor_seconds)}</div>
                    )}
                  </div>
                ) : (
                  <div className="mt-2 text-[11px] text-slate-400">—</div>
                )}
              </div>
            );
          })}
        </div>
        {data.days.every((d: any) => !d.attendance && d.expense.count === 0) && <Empty>Nothing recorded in this month yet.</Empty>}
      </Card>
    );
  }

  // ---------- Week view ----------
  function renderWeekView() {
    if (!data) return <Spinner />;
    const weekStart = getWeekStart(new Date(`${year}-${String(month).padStart(2, "0")}-01`));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const dates: string[] = [];
    for (let d = new Date(weekStart); d <= weekEnd; d = new Date(d)) {
      dates.push(d.toISOString().split("T")[0]);
    }

    const dayData = dates.map((d) => data.days.find((x: any) => x.date === d) || { attendance: null, expense: { count: 0, total_minor: 0 } });

    return (
      <Card>
        <div className="mb-3 flex items-center justify-between text-sm">
          <span className="text-slate-500">Week of {MONTHS[month - 1]} {year}</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {WEEKDAYS.map((d) => (
            <div key={d} className="pb-1 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">{d}</div>
          ))}
          {Array.from({ length: 7 }).map((_, i) => <div key={`b${i}`} />)}
          {dayData.map((d: any, i: number) => {
            const date = dates[i];
            const isToday = date === today;
            return (
              <div
                key={i}
                className={`min-h-[104px] rounded-lg border p-2 ${isToday ? "border-indigo-500 ring-2 ring-indigo-500/20" : "border-slate-200 dark:border-slate-800"} ${d.attendance ? "" : "bg-slate-50/60 dark:bg-slate-950/30"}`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">{d.day}</span>
                  {d.expense.count > 0 && <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{fmtMoney(d.expense.total_minor, currency)}</span>}
                </div>
                {d.attendance ? (
                  <div className="mt-1.5 space-y-1">
                    <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: d.attendance.status.badge_bg_hex, color: d.attendance.status.badge_text_hex }}>
                      {d.attendance.status.display_label}
                    </span>
                    {d.attendance.combined_floor_seconds !== null && (
                      <div className="text-[11px] tabular-nums text-slate-500">{fmtDuration(d.attendance.combined_floor_seconds)}</div>
                    )}
                  </div>
                ) : (
                  <div className="mt-2 text-[11px] text-slate-400">—</div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    );
  }

  // ---------- Day view ----------
  function renderDayView() {
    if (!data) return <Spinner />;
    const dayData = data.days.find((x: any) => x.date === today) || { attendance: null, expense: { count: 0, total_minor: 0 } };

    return (
      <Card>
        <div className="mb-3 flex items-center justify-between text-sm">
          <span className="text-slate-500">Attendance for {today}</span>
          <span className="font-semibold">{fmtDuration(dayData.attendance?.combined_floor_seconds)}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="text-sm font-semibold">Status</span>
            {dayData.attendance ? (
              <span className="inline-block rounded px-2 py-1 text-[10px] font-medium" style={{ background: dayData.attendance.status.badge_bg_hex, color: dayData.attendance.status.badge_text_hex }}>
                {dayData.attendance.status.display_label}
              </span>
            ) : (
              <span className="text-slate-500">—</span>
            )}
          </div>
          <div>
            <span className="text-sm font-semibold">Total spend</span>
            <span className="font-semibold tabular-nums">{fmtMoney(dayData.expense.total_minor, currency)}</span>
          </div>
        </div>
        <div className="mt-3">
          <span className="text-sm font-semibold">Combined floor</span>
          <span className="font-medium tabular-nums">{fmtDuration(dayData.attendance?.combined_floor_seconds)}</span>
        </div>
        {dayData.attendance && dayData.attendance.break_outside_seconds !== null && (
          <div className="mt-2">
            <span className="text-sm font-semibold">Break / outside</span>
            <span className="font-medium tabular-nums">{fmtDuration(dayData.attendance.break_outside_seconds)}</span>
          </div>
        )}
        {Empty}
      </Card>
    );
  }

  // ---------- UI ----------
  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle="Attendance status and daily spend in one view"
        actions={
          <div className="flex items-center gap-4">
            <button className="btn-ghost" onClick={() => shift(-1)}>← Prev</button>
            <div className="min-w-40 text-center font-medium">{view === "month" ? `${MONTHS[month - 1]} ${year}` : view === "week" ? `Week of ${MONTHS[month - 1]} ${year}` : today}</div>
            <button className="btn-ghost" onClick={() => shift(1)}>Next →</button>
            <div className="flex gap-2">
              <button
                className={`btn-ghost ${view === "month" ? "active" : ""}`}
                onClick={() => setViewMode("month")}
              >
                Month
              </button>
              <button
                className={`btn-ghost ${view === "week" ? "active" : ""}`}
                onClick={() => setViewMode("week")}
              >
                Week
              </button>
              <button
                className={`btn-ghost ${view === "day" ? "active" : ""}`}
                onClick={() => setViewMode("day")}
              >
                Day
              </button>
            </div>
            <button className="btn-ghost" onClick={() => { setYear(Number(today.slice(0, 4))); setMonth(Number(today.slice(5, 7))); setViewMode("month"); }}>Today</button>
          </div>
        }
      />
      <ErrorBox message={error} />
      {view === "month" ? renderMonthView() : view === "week" ? renderWeekView() : renderDayView()}
    </div>
  );
}
