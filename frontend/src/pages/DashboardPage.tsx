import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from "recharts";
import { CalendarDays, Clock, Info, RefreshCw } from "lucide-react";
import { api } from "../api";
import { Badge, Card, ErrorBox, PageHeader, Spinner, Stat } from "../components/ui";
import { fmtDuration, fmtMoney, MONTHS, todayIso, WEEKDAYS } from "../lib/format";

const TARGET_HOURS = [7, 8, 9, 10, 11, 12];
const TARGET_MINUTES = [0, 15, 30, 45];

const STATUS_COLORS: Record<string, string> = {
  ATTENDANCE: "#22c55e",
  WEEKLY_OFF: "#94a3b8",
  PAID_LEAVE: "#3b82f6",
  HOLIDAY: "#f59e0b",
  HOLIDAY_WEEKLY_OFF: "#d97706",
  MISSING_PUNCH: "#f97316",
  NOT_LOGGED: "#cbd5e1",
};

export function DashboardPage() {
  const [settings, setSettings] = useState<any>(null);
  const [anchor, setAnchor] = useState(todayIso().slice(0, 7) + "-01");
  const [basis, setBasis] = useState("COMBINED_FLOOR");
  const [target, setTarget] = useState(34200);
  const [summary, setSummary] = useState<any>(null);
  const [series, setSeries] = useState<any>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [leaveDays, setLeaveDays] = useState(0);
  const [sim, setSim] = useState<any>(null);
  const [exitForm, setExitForm] = useState({ check_in: "09:00:00", target_seconds: 34200, break_seconds: 1800 });
  const [exitRes, setExitRes] = useState<any>(null);
  const [todayCal, setTodayCal] = useState<any>(null);

  useEffect(() => {
    const t = todayIso();
    api
      .get(`/calendar?year=${t.slice(0, 4)}&month=${Number(t.slice(5, 7))}`)
      .then((d) => setTodayCal(d.days.find((x: any) => x.date === t) ?? null))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api.get("/settings").then((s) => {
      setSettings(s);
      setBasis(s.calculation_basis);
      setTarget(s.target_daily_seconds);
      setLeaveDays(0);
      setExitForm((f) => ({ ...f, target_seconds: s.target_daily_seconds }));
    }).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!settings) return;
    const run = async () => {
      setLoading(true);
      setError("");
      try {
        const q = `period=month&anchor=${anchor}&basis=${basis}&target=${target}`;
        const [s, ser] = await Promise.all([api.get(`/intelligence/summary?${q}`), api.get(`/intelligence/series?${q}`)]);
        setSummary(s);
        setSeries(ser);
      } catch (e: any) {
        setError(e.message || String(e));
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [settings, anchor, basis, target]);

  useEffect(() => {
    if (!summary) return;
    api.post("/intelligence/leave-simulation", { anchor, basis, target, leave_days: leaveDays })
      .then(setSim)
      .catch((e) => setError(e.message));
  }, [summary, leaveDays, anchor, basis, target]);

  const chartData = useMemo(
    () =>
      (series?.points || []).map((p: any) => ({
        date: p.date.slice(8),
        fullDate: p.date,
        hours: p.achieved_seconds !== null ? +(p.achieved_seconds / 3600).toFixed(2) : 0,
        target: +(target / 3600).toFixed(2),
        status: p.status,
      })),
    [series, target],
  );

  async function runExit(e: React.FormEvent) {
    e.preventDefault();
    try {
      setExitRes(await api.post("/intelligence/exit-time", { ...exitForm, basis }));
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function refresh() {
    if (!settings) return;
    const q = `period=month&anchor=${anchor}&basis=${basis}&target=${target}`;
    const [s, ser] = await Promise.all([api.get(`/intelligence/summary?${q}`), api.get(`/intelligence/series?${q}`)]);
    setSummary(s);
    setSeries(ser);
  }

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle="Monthly attendance intelligence, leave planning and exit time"
        actions={
          <>
            <input type="month" className="input !w-auto" value={anchor.slice(0, 7)} onChange={(e) => setAnchor(e.target.value + "-01")} aria-label="Month" />
            <button className="btn-ghost" onClick={refresh}><RefreshCw size={15} /> Refresh</button>
          </>
        }
      />
      <ErrorBox message={error} />
      <div className="mb-5">
        <TodayCard data={todayCal} currency={settings?.default_currency ?? "INR"} />
      </div>
      {summary && summary.policy_status === "provisional" && (
        <div className="mb-5 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <Info size={17} className="mt-0.5 shrink-0" />
          <div>
            <span className="font-medium">Provisional policy in use.</span> Leave-credit and average rules (OPEN-1..10) are not confirmed yet. Answers live in Settings → Leave policy.
          </div>
        </div>
      )}
      {settings && (
        <div className="mb-5 flex flex-wrap items-end gap-4">
          <div>
            <label className="label">Calculation basis</label>
            <select className="input !w-auto" value={basis} onChange={(e) => setBasis(e.target.value)}>
              <option value="COMBINED_FLOOR">Combined floor time</option>
              <option value="TOTAL_SPAN">Total span</option>
            </select>
          </div>
          <div>
            <label className="label">Daily target (hours · minutes)</label>
            <div className="flex gap-2">
              <select className="input !w-auto" aria-label="Target hours" value={Math.floor(target / 3600)} onChange={(e) => setTarget(Number(e.target.value) * 3600 + (target % 3600))}>
                {TARGET_HOURS.map((h) => <option key={h} value={h}>{h} h</option>)}
              </select>
              <select className="input !w-auto" aria-label="Target minutes" value={Math.floor((target % 3600) / 60)} onChange={(e) => setTarget(Math.floor(target / 3600) * 3600 + Number(e.target.value) * 60)}>
                {TARGET_MINUTES.map((m) => <option key={m} value={m}>{String(m).padStart(2, "0")} m</option>)}
              </select>
            </div>
          </div>
          <div className="pb-1.5 text-xs text-slate-500">
            {summary ? `${summary.from} → ${summary.to}` : ""} · target {fmtDuration(target)}
            {settings.company_expected_daily_seconds != null && (
              <div>Company expectation: {fmtDuration(settings.company_expected_daily_seconds)}/day · window {settings.work_window_start}–{settings.work_window_end}</div>
            )}
          </div>
        </div>
      )}

      {loading && !summary ? (
        <Spinner />
      ) : summary ? (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <Stat
              label="Average achieved"
              value={summary.avg_display}
              hint={`vs target ${summary.target_display}`}
              tone={summary.avg_seconds === null ? "default" : summary.avg_seconds >= target ? "good" : "bad"}
            />
            <Stat label="Total achieved" value={summary.total_display} hint={`${summary.counted_days} counted day(s)`} />
            <Stat
              label="Surplus / deficit"
              value={summary.surplus_deficit_display}
              hint={summary.is_surplus === null ? "no counted days" : summary.is_surplus ? "surplus" : "deficit"}
              tone={summary.is_surplus === null ? "default" : summary.is_surplus ? "good" : "bad"}
            />
            <Stat label="Counted days" value={summary.counted_days} hint={`${summary.excluded?.length ?? 0} excluded`} />
            <Stat
              label="Avg delta per day"
              value={fmtDuration(summary.avg_delta_seconds)}
              tone={summary.avg_delta_seconds === null ? "default" : summary.avg_delta_seconds >= 0 ? "good" : "bad"}
              hint={summary.policy_status === "confirmed" ? "Policy confirmed" : "Policy provisional"}
            />
          </div>

          <div className="mb-5 grid gap-5 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-semibold">Daily achieved vs target (hours)</h2>
                <span className="text-xs text-slate-500">bars show counted days only</span>
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.25} />
                    <XAxis dataKey="date" fontSize={11} />
                    <YAxis fontSize={11} />
                    <Tooltip
                      formatter={(v: any) => [`${v} h`, "Achieved"]}
                      labelFormatter={(l: any, payload: any) => payload?.[0]?.payload?.fullDate || l}
                    />
                    <ReferenceLine y={+(target / 3600).toFixed(2)} stroke="#6366f1" strokeDasharray="4 4" />
                    <Bar dataKey="hours" radius={[4, 4, 0, 0]}>
                      {chartData.map((d: any) => (
                        <Cell key={d.fullDate} fill={STATUS_COLORS[d.status] || "#6366f1"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                {Object.entries(series?.status_distribution || {}).map(([k, v]) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLORS[k] || "#6366f1" }} />
                    {k.replaceAll("_", " ").toLowerCase()} · {v as number}
                  </span>
                ))}
              </div>
            </Card>

            <Card>
              <h2 className="mb-3 font-semibold">Leave planner</h2>
              {sim ? (
                <div className="space-y-3 text-sm">
                  <div className="flex items-center justify-between"><span className="text-slate-500">Leave days to simulate</span><span className="font-semibold">{leaveDays}</span></div>
                  <input type="range" min={0} max={sim.remaining_working_days} value={leaveDays} onChange={(e) => setLeaveDays(Number(e.target.value))} className="w-full accent-indigo-600" />
                  <div className="grid grid-cols-2 gap-2">
                    <MiniStat label="Remaining working days" value={String(sim.remaining_working_days)} />
                    <MiniStat label="After leave" value={String(sim.remaining_after_leave)} />
                    <MiniStat label="Required daily" value={sim.required_daily_display} />
                    <MiniStat label="Projected avg" value={sim.projected_avg_display} />
                  </div>
                  <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-950/60">
                    <div className="text-xs text-slate-500">Maximum leave possible this month</div>
                    <div className="text-xl font-semibold">{sim.max_leave_possible} day(s)</div>
                    <div className="mt-1 text-xs text-slate-500">Projected surplus/deficit after leave: {fmtDuration(sim.surplus_deficit_after_seconds)}</div>
                  </div>
                  <ul className="list-inside list-disc space-y-0.5 text-xs text-slate-500">
                    {sim.assumptions.map((a: string) => <li key={a}>{a}</li>)}
                  </ul>
                </div>
              ) : (
                <Spinner />
              )}
            </Card>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold">Excluded days</h2>
              {summary.excluded?.length ? (
                <div className="max-h-64 overflow-auto">
                  <table className="w-full">
                    <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">Date</th><th className="th">Status</th><th className="th">Reason</th></tr></thead>
                    <tbody>
                      {summary.excluded.map((e: any) => (
                        <tr key={e.date} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                          <td className="td tabular-nums">{e.date}</td>
                          <td className="td"><Badge bg={STATUS_COLORS[e.status]}>{e.status.replaceAll("_", " ").toLowerCase()}</Badge></td>
                          <td className="td text-slate-500">{e.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No excluded days in this period.</p>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center gap-2">
                <Clock size={17} />
                <h2 className="font-semibold">Exit time calculator</h2>
              </div>
              <form onSubmit={runExit} className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">Check-in (HH:MM:SS)</label>
                  <input className="input" value={exitForm.check_in} onChange={(e) => setExitForm({ ...exitForm, check_in: e.target.value })} placeholder="09:00:00" />
                </div>
                <div>
                  <label className="label">Target (hours · minutes)</label>
                  <div className="flex gap-2">
                    <select className="input" aria-label="Exit target hours" value={Math.floor(exitForm.target_seconds / 3600)} onChange={(e) => setExitForm({ ...exitForm, target_seconds: Number(e.target.value) * 3600 + (exitForm.target_seconds % 3600) })}>
                      {TARGET_HOURS.map((h) => <option key={h} value={h}>{h} h</option>)}
                    </select>
                    <select className="input" aria-label="Exit target minutes" value={Math.floor((exitForm.target_seconds % 3600) / 60)} onChange={(e) => setExitForm({ ...exitForm, target_seconds: Math.floor(exitForm.target_seconds / 3600) * 3600 + Number(e.target.value) * 60 })}>
                      {TARGET_MINUTES.map((m) => <option key={m} value={m}>{String(m).padStart(2, "0")} m</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label">Break (minutes)</label>
                  <input className="input" type="number" min="0" value={Math.round(exitForm.break_seconds / 60)} onChange={(e) => setExitForm({ ...exitForm, break_seconds: Math.round(Number(e.target.value) * 60) })} />
                </div>
                <div className="sm:col-span-3">
                  <button className="btn-primary" type="submit">Calculate exit time</button>
                </div>
              </form>
              {exitRes && (
                <div className="mt-4 rounded-lg bg-slate-50 p-4 dark:bg-slate-950/60">
                  <div className="text-xs text-slate-500">Planned exit time ({basis === "COMBINED_FLOOR" ? "combined floor" : "total span"})</div>
                  <div className="text-3xl font-semibold tabular-nums">{exitRes.exit_time}{exitRes.crosses_midnight ? " (next day)" : ""}</div>
                  <ul className="mt-2 space-y-0.5 text-xs text-slate-500">
                    {(exitRes.explanation || []).map((l: string) => <li key={l}>{l}</li>)}
                  </ul>
                </div>
              )}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-2.5 dark:border-slate-800">
      <div className="text-[11px] text-slate-500">{label}</div>
      <div className="mt-0.5 font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function TodayCard({ data, currency }: { data: any; currency: string }) {
  const t = todayIso();
  const [ty, tm, td] = t.split("-").map(Number);
  const weekday = WEEKDAYS[(new Date(ty, tm - 1, td).getDay() + 6) % 7];
  const att = data?.attendance;
  const events: any[] = data?.events ?? [];
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow duration-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
      <div
        aria-hidden
        className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-indigo-500/10 blur-2xl"
      />
      <div className="relative flex flex-wrap items-center gap-x-8 gap-y-4">
        <div className="min-w-48">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-400">
            <CalendarDays size={12} /> Today
          </div>
          <div className="mt-1 text-2xl font-semibold tracking-tight">
            {weekday}, {td} {MONTHS[tm - 1]} {ty}
          </div>
          <div className="mt-2">
            {att ? (
              <span
                className="inline-block rounded-full px-2.5 py-0.5 text-xs font-medium"
                style={{
                  background: att.status.badge_bg_hex,
                  color: att.status.badge_text_hex,
                }}
              >
                {att.status.display_label}
              </span>
            ) : (
              <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                No attendance recorded
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-1 flex-wrap items-center gap-x-8 gap-y-3">
          <div>
            <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Combined floor
            </div>
            <div className="text-3xl font-semibold tabular-nums">
              {fmtDuration(att?.combined_floor_seconds)}
            </div>
          </div>
          <TodayStat label="Check-in" value={att?.first_check_in ?? "—"} />
          <TodayStat label="Check-out" value={att?.last_check_out ?? "—"} />
          <TodayStat label="Spent" value={fmtMoney(data?.expense?.total_minor ?? 0, currency)} />
          <TodayStat label="Events" value={String(events.length)} />
        </div>
      </div>
    </div>
  );
}

function TodayStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</div>
      <div className="mt-0.5 text-sm font-semibold tabular-nums">{value}</div>
    </div>
  );
}
