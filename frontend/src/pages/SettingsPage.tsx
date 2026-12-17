import { useEffect, useState } from "react";
import { Save, ShieldAlert, ShieldCheck } from "lucide-react";
import { api } from "../api";
import { applyTheme, useAuth } from "../App";
import { Badge, Card, ErrorBox, PageHeader, Spinner, Toggle } from "../components/ui";
import { WEEKDAYS, fmtDuration } from "../lib/format";

const POLICY_FIELDS: { key: string; label: string; help: string; type: "bool" | "select"; options?: [string, string][] }[] = [
  { key: "credit_paid_leave", label: "OPEN-1 · Credit target for Paid leave", help: "Paid leave day earns the daily target as achieved time.", type: "bool" },
  { key: "paid_leave_in_denominator", label: "OPEN-2 · Paid leave in denominator", help: "If credited, does the day also count in the average denominator?", type: "bool" },
  { key: "exclude_weekly_off", label: "OPEN-3 · Exclude Weekly off", help: "Exclude weekly-off days from the average.", type: "bool" },
  { key: "exclude_holiday", label: "OPEN-4 · Exclude Holiday", help: "Exclude Holiday and Holiday + weekly off days from the average.", type: "bool" },
  { key: "surplus_definition", label: "OPEN-5 · Surplus/deficit definition", help: "How the headline surplus/deficit is computed.", type: "select", options: [["sum_daily", "Sum of daily (achieved − target)"], ["avg_gap_days", "(Average − target) × counted days"]] },
  { key: "count_missing_as_zero", label: "OPEN-6 · Missing punch / Not logged as zero", help: "Count these days in the denominator with 0 achieved.", type: "bool" },
  { key: "missing_measure_as_zero", label: "OPEN-7 · Missing measure counts as zero", help: "For an Attendance day where the chosen measure is NULL.", type: "bool" },
  { key: "max_leave_rule", label: "OPEN-8 · Maximum leave possible rule", help: "Condition the leave planner keeps when maximising leave days.", type: "select", options: [["avg_ge_target", "Projected average ≥ target"], ["surplus_ge_zero", "Projected surplus ≥ 0"]] },
  { key: "projection_mode", label: "OPEN-9 · Projection mode", help: "How the projection treats the rest of the month.", type: "select", options: [["counted_plus_remaining", "Counted days so far + remaining days at target"], ["all_month_days", "All applicable days in the month"]] },
];

export function SettingsPage() {
  const { setUser } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [form, setForm] = useState<any>({});
  const [policy, setPolicy] = useState<any>({});
  const [holidays, setHolidays] = useState("");
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ current_password: "", new_password: "", confirm: "" });
  const [pwError, setPwError] = useState("");

  useEffect(() => {
    api.get("/settings").then((s) => {
      setData(s);
      setForm({
        display_name: s.display_name,
        target_daily_seconds: s.target_daily_seconds,
        company_expected_daily_seconds: s.company_expected_daily_seconds,
        work_window_start: s.work_window_start,
        work_window_end: s.work_window_end,
        calculation_basis: s.calculation_basis,
        default_currency: s.default_currency,
        theme: s.theme,
      });
      setPolicy({ ...s.leave_policy });
      setHolidays((s.leave_policy.holiday_dates || []).join(", "));
    }).catch((e) => setError(e.message));
  }, []);

  function buildPolicy() {
    return {
      ...policy,
      holiday_dates: holidays.split(",").map((s) => s.trim()).filter(Boolean),
    };
  }

  async function save(confirmPolicy?: boolean) {
    setError(""); setMsg(""); setBusy(true);
    try {
      const res = await api.patch("/settings", {
        ...form,
        leave_policy: buildPolicy(),
        ...(confirmPolicy === undefined ? {} : { confirm_policy: confirmPolicy }),
      });
      setData(res);
      setForm((f: any) => ({ ...f, theme: res.theme, target_daily_seconds: res.target_daily_seconds }));
      setPolicy({ ...res.leave_policy });
      applyTheme(res.theme);
      setUser(res);
      setMsg(confirmPolicy === true ? "Settings saved and policy marked as confirmed." : confirmPolicy === false ? "Policy marked as provisional." : "Settings saved.");
    } catch (e: any) {
      setError(e.message + (e.details ? ` — ${JSON.stringify(e.details)}` : ""));
    } finally {
      setBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError("");
    if (pw.new_password.length < 10) return setPwError("New password must be at least 10 characters.");
    if (pw.new_password !== pw.confirm) return setPwError("New passwords do not match.");
    try {
      await api.post("/auth/change-password", { current_password: pw.current_password, new_password: pw.new_password });
      setMsg("Password changed. Please sign in again.");
      window.location.reload();
    } catch (err: any) {
      setPwError(err.message);
    }
  }

  if (!data) return <Spinner />;
  const provisional = data.policy_status !== "confirmed";

  return (
    <div>
      <PageHeader title="Settings" subtitle="Profile, working-hour preferences, leave policy and security" />
      <ErrorBox message={error} />
      {msg && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{msg}</div>}

      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <h2 className="mb-4 font-semibold">Profile & working hours</h2>
          <div className="space-y-4">
            <div>
              <label className="label">Display name</label>
              <input className="input" value={form.display_name || ""} onChange={(e) => setForm({ ...form, display_name: e.target.value })} maxLength={80} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Daily target (hours · minutes)</label>
                <div className="flex gap-2">
                  <select className="input" aria-label="Target hours" value={Math.floor((form.target_daily_seconds || 34200) / 3600)} onChange={(e) => setForm({ ...form, target_daily_seconds: Number(e.target.value) * 3600 + ((form.target_daily_seconds || 34200) % 3600) })}>
                    {[7, 8, 9, 10, 11, 12].map((h) => <option key={h} value={h}>{h} h</option>)}
                  </select>
                  <select className="input" aria-label="Target minutes" value={Math.floor(((form.target_daily_seconds || 34200) % 3600) / 60)} onChange={(e) => setForm({ ...form, target_daily_seconds: Math.floor((form.target_daily_seconds || 34200) / 3600) * 3600 + Number(e.target.value) * 60 })}>
                    {[0, 15, 30, 45].map((m) => <option key={m} value={m}>{String(m).padStart(2, "0")} m</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Calculation basis</label>
                <select className="input" value={form.calculation_basis} onChange={(e) => setForm({ ...form, calculation_basis: e.target.value })}>
                  <option value="COMBINED_FLOOR">Combined floor time</option>
                  <option value="TOTAL_SPAN">Total span</option>
                </select>
              </div>
              <div>
                <label className="label">Default currency</label>
                <input className="input" value={form.default_currency || ""} onChange={(e) => setForm({ ...form, default_currency: e.target.value.toUpperCase() })} maxLength={3} />
              </div>
              <div>
                <label className="label">Theme</label>
                <select className="input" value={form.theme} onChange={(e) => setForm({ ...form, theme: e.target.value })}>
                  <option value="system">System</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </div>
            </div>
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="mb-2 text-sm font-semibold">Company expectation (informational)</h3>
              <p className="mb-3 text-xs text-slate-500">What the company expects — not forced on your daily target. Used as a reference for 9:00–18:00 window and 9h/day; your own target above stays flexible.</p>
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="label">Expected daily (hours · minutes)</label>
                  <div className="flex gap-2">
                    <select className="input" aria-label="Expected hours" value={Math.floor((form.company_expected_daily_seconds || 32400) / 3600)} onChange={(e) => setForm({ ...form, company_expected_daily_seconds: Number(e.target.value) * 3600 + ((form.company_expected_daily_seconds || 32400) % 3600) })}>
                      {[7, 8, 9, 10, 11, 12].map((h) => <option key={h} value={h}>{h} h</option>)}
                    </select>
                    <select className="input" aria-label="Expected minutes" value={Math.floor(((form.company_expected_daily_seconds || 32400) % 3600) / 60)} onChange={(e) => setForm({ ...form, company_expected_daily_seconds: Math.floor((form.company_expected_daily_seconds || 32400) / 3600) * 3600 + Number(e.target.value) * 60 })}>
                      {[0, 15, 30, 45].map((m) => <option key={m} value={m}>{String(m).padStart(2, "0")} m</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="label">Work window starts</label>
                  <input type="time" className="input" value={form.work_window_start || "09:00"} onChange={(e) => setForm({ ...form, work_window_start: e.target.value })} />
                </div>
                <div>
                  <label className="label">Work window ends</label>
                  <input type="time" className="input" value={form.work_window_end || "18:00"} onChange={(e) => setForm({ ...form, work_window_end: e.target.value })} />
                </div>
              </div>
            </div>
            <button className="btn-primary" onClick={() => save()} disabled={busy}><Save size={16} /> Save profile</button>
          </div>
        </Card>

        <Card>
          <h2 className="mb-4 font-semibold">Change password</h2>
          <ErrorBox message={pwError} />
          <form onSubmit={changePassword} className="space-y-3">
            <div><label className="label">Current password</label><input type="password" autoComplete="current-password" className="input" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} required /></div>
            <div><label className="label">New password (min 10 characters)</label><input type="password" autoComplete="new-password" className="input" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} required minLength={10} /></div>
            <div><label className="label">Confirm new password</label><input type="password" autoComplete="new-password" className="input" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required /></div>
            <button type="submit" className="btn-primary">Change password</button>
            <p className="text-xs text-slate-500">Changing the password invalidates all existing sessions.</p>
          </form>
        </Card>
      </div>

      <Card className="mt-5">
        <div className="mb-1 flex flex-wrap items-center gap-2">
          <h2 className="font-semibold">Leave, average & projection policy (OPEN-1..10)</h2>
          {provisional ? (
            <Badge bg="#fef3c7" color="#92400e"><span className="inline-flex items-center gap-1"><ShieldAlert size={12} /> provisional</span></Badge>
          ) : (
            <Badge bg="#dcfce7" color="#166534"><span className="inline-flex items-center gap-1"><ShieldCheck size={12} /> confirmed</span></Badge>
          )}
        </div>
        <p className="mb-4 text-sm text-slate-500">
          These outcomes are <em>provisional</em> until you confirm them. Changing a value here does not retroactively change stored attendance; it only changes how averages, surplus and leave planning are calculated.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {POLICY_FIELDS.map((f) => (
            <div key={f.key} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
              {f.type === "bool" ? (
                <Toggle checked={Boolean(policy[f.key])} onChange={(v) => setPolicy({ ...policy, [f.key]: v })} label={f.label} />
              ) : (
                <>
                  <label className="mb-1 block text-sm font-medium">{f.label}</label>
                  <select className="input" value={policy[f.key] || ""} onChange={(e) => setPolicy({ ...policy, [f.key]: e.target.value })}>
                    {f.options?.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </>
              )}
              <p className="mt-1.5 text-xs text-slate-500">{f.help}</p>
            </div>
          ))}
          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <div className="mb-2 text-sm font-medium">OPEN-10 · Weekly-off days</div>
            <div className="flex flex-wrap gap-3">
              {WEEKDAYS.map((d, i) => (
                <Toggle
                  key={d}
                  checked={(policy.weekly_off_days || []).includes(i)}
                  onChange={(v) => {
                    const cur: number[] = policy.weekly_off_days || [];
                    setPolicy({ ...policy, weekly_off_days: v ? [...new Set([...cur, i])].sort() : cur.filter((x) => x !== i) });
                  }}
                  label={d}
                />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">Used to count remaining working days for projections and leave planning.</p>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
            <label className="mb-1 block text-sm font-medium">Fixed holiday dates (optional)</label>
            <input className="input" placeholder="2026-01-26, 2026-08-15" value={holidays} onChange={(e) => setHolidays(e.target.value)} />
            <p className="mt-1.5 text-xs text-slate-500">Comma-separated YYYY-MM-DD dates. No holiday calendar is hardcoded.</p>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-primary" onClick={() => save()} disabled={busy}><Save size={16} /> Save policy (keep provisional)</button>
          <button className="btn-ghost" onClick={() => save(true)} disabled={busy}><ShieldCheck size={16} /> Save & confirm policy</button>
          {!provisional && <button className="btn-ghost" onClick={() => save(false)} disabled={busy}>Revert to provisional</button>}
        </div>
      </Card>
    </div>
  );
}
