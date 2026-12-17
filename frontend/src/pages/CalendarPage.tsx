import { useEffect, useState } from "react";
import { api } from "../api";
import { Card, Empty, ErrorBox, PageHeader, Spinner } from "../components/ui";
import { MONTHS, WEEKDAYS, fmtDuration, fmtMoney, todayIso } from "../lib/format";

export function CalendarPage() {
  const today = todayIso();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [data, setData] = useState<any>(null);
  const [currency, setCurrency] = useState("INR");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/settings").then((s) => setCurrency(s.default_currency)).catch(() => {});
  }, []);

  useEffect(() => {
    setError("");
    api.get(`/calendar?year=${year}&month=${month}`).then(setData).catch((e) => setError(e.message));
  }, [year, month]);

  function shift(delta: number) {
    let m = month + delta;
    let y = year;
    if (m < 1) { m = 12; y -= 1; }
    if (m > 12) { m = 1; y += 1; }
    setYear(y);
    setMonth(m);
  }

  const blanks = data ? (data.first_weekday + 6) % 7 : 0;

  return (
    <div>
      <PageHeader
        title="Calendar"
        subtitle="Attendance status and daily spend in one view"
        actions={
          <div className="flex items-center gap-2">
            <button className="btn-ghost" onClick={() => shift(-1)}>← Prev</button>
            <div className="min-w-40 text-center font-medium">{MONTHS[month - 1]} {year}</div>
            <button className="btn-ghost" onClick={() => shift(1)}>Next →</button>
            <button className="btn-ghost" onClick={() => { setYear(Number(today.slice(0, 4))); setMonth(Number(today.slice(5, 7))); }}>Today</button>
          </div>
        }
      />
      <ErrorBox message={error} />
      {!data ? (
        <Spinner />
      ) : (
        <Card>
          <div className="mb-3 flex items-center justify-between text-sm">
            <span className="text-slate-500">Month total spend</span>
            <span className="font-semibold tabular-nums">{fmtMoney(data.total_expense_minor, currency)}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {WEEKDAYS.map((d) => (
              <div key={d} className="pb-1 text-center text-xs font-semibold uppercase tracking-wide text-slate-500">{d}</div>
            ))}
            {Array.from({ length: blanks }).map((_, i) => <div key={`b${i}`} />)}
            {data.days.map((d: any) => {
              const att = d.attendance;
              const isToday = d.date === today;
              return (
                <div
                  key={d.date}
                  className={`min-h-[104px] rounded-lg border p-2 ${isToday ? "border-indigo-500 ring-2 ring-indigo-500/20" : "border-slate-200 dark:border-slate-800"} ${att ? "" : "bg-slate-50/60 dark:bg-slate-950/30"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{d.day}</span>
                    {d.expense.count > 0 && <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{fmtMoney(d.expense.total_minor, currency)}</span>}
                  </div>
                  {att ? (
                    <div className="mt-1.5 space-y-1">
                      <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-medium" style={{ background: att.status.badge_bg_hex, color: att.status.badge_text_hex }}>
                        {att.status.display_label}
                      </span>
                      {att.combined_floor_seconds !== null && (
                        <div className="text-[11px] tabular-nums text-slate-500">{fmtDuration(att.combined_floor_seconds)}</div>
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
      )}
    </div>
  );
}
