import { useEffect, useState } from "react";
import { Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { Card, ErrorBox, PageHeader, Spinner, Stat } from "../components/ui";
import { fmtMoney, todayIso } from "../lib/format";

const PIE_COLORS = ["#6366f1", "#ec4899", "#f97316", "#14b8a6", "#0ea5e9", "#a855f7", "#22c55e", "#eab308", "#ef4444", "#64748b"];

export function AnalyticsPage() {
  const today = todayIso();
  const [from, setFrom] = useState(today.slice(0, 4) + "-01-01");
  const [to, setTo] = useState(today);
  const [data, setData] = useState<any>(null);
  const [currency, setCurrency] = useState("INR");
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/settings").then((s) => setCurrency(s.default_currency)).catch(() => {});
  }, []);

  useEffect(() => {
    setError("");
    const p = new URLSearchParams();
    if (from) p.set("from", from);
    if (to) p.set("to", to);
    api.get(`/expenses/analytics?${p}`).then(setData).catch((e) => setError(e.message));
  }, [from, to]);

  const catData = data ? Object.entries(data.by_category).map(([name, minor]) => ({ name, value: (minor as number) / 100 })) : [];
  const monthData = data ? Object.entries(data.by_month).sort().map(([m, minor]) => ({ month: m, amount: (minor as number) / 100 })) : [];

  return (
    <div>
      <PageHeader
        title="Analytics"
        subtitle="Spending by category, month, payment method and office vs non-office days"
        actions={
          <>
            <input type="date" className="input !w-auto" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From" />
            <span className="text-slate-400">→</span>
            <input type="date" className="input !w-auto" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To" />
          </>
        }
      />
      <ErrorBox message={error} />
      {!data ? (
        <Spinner />
      ) : (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Total consumption" value={fmtMoney(data.total_consumption_minor, currency)} hint={`${data.expense_count} expense(s) total`} />
            <Stat label="Savings & investments" value={fmtMoney(data.savings_investment_minor, currency)} hint="excluded from consumption views" />
            <Stat label="Office-day spend" value={fmtMoney(data.office_day_minor, currency)} hint="on Attendance / missing-punch days" />
            <Stat label="Non-office-day spend" value={fmtMoney(data.non_office_day_minor, currency)} hint={`unmapped dates: ${fmtMoney(data.unknown_day_minor, currency)}`} />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <Card>
              <h2 className="mb-3 font-semibold">By category (consumption)</h2>
              {catData.length ? (
                <div className="h-80">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={catData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={100} paddingAngle={2} label={({ name }: any) => name}>
                        {catData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v: any) => fmtMoney(Math.round(Number(v) * 100), currency)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="py-16 text-center text-sm text-slate-500">No consumption expenses in this range.</p>
              )}
              {catData.length > 0 && (
                <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {catData.map((c, i) => (
                    <div key={c.name} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />{c.name}</span>
                      <span className="tabular-nums text-slate-500">{fmtMoney(Math.round(c.value * 100), currency)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <div className="space-y-5">
              <Card>
                <h2 className="mb-3 font-semibold">By month</h2>
                {monthData.length ? (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={monthData} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                        <XAxis dataKey="month" fontSize={11} />
                        <YAxis fontSize={11} />
                        <Tooltip formatter={(v: any) => fmtMoney(Math.round(Number(v) * 100), currency)} />
                        <Bar dataKey="amount" fill="#6366f1" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500">No data.</p>
                )}
              </Card>
              <Card>
                <h2 className="mb-3 font-semibold">By payment method</h2>
                {Object.keys(data.by_payment_method).length ? (
                  <div className="space-y-2">
                    {Object.entries(data.by_payment_method).sort((a, b) => (b[1] as number) - (a[1] as number)).map(([name, minor]) => {
                      const pct = data.total_consumption_minor ? Math.round(((minor as number) / data.total_consumption_minor) * 100) : 0;
                      return (
                        <div key={name}>
                          <div className="mb-1 flex justify-between text-sm"><span>{name}</span><span className="tabular-nums text-slate-500">{fmtMoney(minor as number, currency)} · {pct}%</span></div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"><div className="h-full bg-indigo-500" style={{ width: `${pct}%` }} /></div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">No consumption expenses in this range.</p>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
