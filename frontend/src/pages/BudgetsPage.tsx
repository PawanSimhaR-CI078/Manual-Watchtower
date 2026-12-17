import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Card, ErrorBox, PageHeader, Spinner } from "../components/ui";
import { MONTHS, fmtMoney, parseMoneyToMinor, todayIso } from "../lib/format";

export function BudgetsPage() {
  const today = todayIso();
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [month, setMonth] = useState(Number(today.slice(5, 7)));
  const [data, setData] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [inputs, setInputs] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const [b, cats, s] = await Promise.all([
        api.get(`/budgets?year=${year}&month=${month}`),
        api.get("/categories"),
        api.get("/settings"),
      ]);
      setData(b);
      setCategories(cats.filter((c: any) => c.is_active));
      setCurrency(s.default_currency);
      const existing: Record<number, string> = {};
      for (const item of b.items) existing[item.category_id] = (item.budget_amount_minor / 100).toFixed(2);
      setInputs(existing);
    } catch (e: any) {
      setError(e.message);
    }
  }, [year, month]);

  useEffect(() => { load(); }, [load]);

  async function saveBudget(categoryId: number) {
    setError("");
    setMsg("");
    const raw = inputs[categoryId];
    if (raw === undefined || raw === "") return;
    try {
      const minor = parseMoneyToMinor(raw);
      await api.put("/budgets", { category_id: categoryId, budget_year: year, budget_month: month, budget_amount_minor: minor, currency_code: currency });
      setMsg("Budget saved.");
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function removeBudget(id: number) {
    if (!window.confirm("Remove this budget for the month?")) return;
    try {
      await api.delete(`/budgets/${id}`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const byCat = Object.fromEntries((data?.items || []).map((b: any) => [b.category_id, b]));

  return (
    <div>
      <PageHeader
        title="Budgets"
        subtitle="Monthly envelope per category with spending, remaining and projection"
        actions={
          <>
            <select className="input !w-auto" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="Month">
              {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
            </select>
            <input type="number" className="input !w-24" value={year} min={2000} max={2100} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year" />
          </>
        }
      />
      <ErrorBox message={error} />
      {msg && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{msg}</div>}
      {!data ? (
        <Spinner />
      ) : (
        <>
          <div className="mb-5 grid gap-4 sm:grid-cols-3">
            <Card><div className="text-xs text-slate-500">Total budget</div><div className="mt-1 text-2xl font-semibold tabular-nums">{fmtMoney(data.total_budget_minor, currency)}</div></Card>
            <Card><div className="text-xs text-slate-500">Total spent (excluding savings/investment)</div><div className="mt-1 text-2xl font-semibold tabular-nums">{fmtMoney(data.total_spent_minor, currency)}</div></Card>
            <Card><div className="text-xs text-slate-500">Remaining</div><div className={`mt-1 text-2xl font-semibold tabular-nums ${data.total_budget_minor - data.total_spent_minor < 0 ? "text-rose-600" : "text-emerald-600"}`}>{fmtMoney(data.total_budget_minor - data.total_spent_minor, currency)}</div></Card>
          </div>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px]">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="th">Category</th><th className="th">Type</th><th className="th text-right">Monthly budget</th>
                    <th className="th text-right">Spent</th><th className="th text-right">Remaining</th><th className="th text-right">Projected month-end</th><th className="th">Progress</th><th className="th"></th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => {
                    const b = byCat[c.category_id];
                    const pct = b && b.budget_amount_minor > 0 ? Math.min(150, Math.round((b.spent_minor / b.budget_amount_minor) * 100)) : 0;
                    return (
                      <tr key={c.category_id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                        <td className="td"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.color_hex }} />{c.category_name}</td>
                        <td className="td text-xs text-slate-500">{c.category_type.replaceAll("_", " ").toLowerCase()}</td>
                        <td className="td text-right">
                          <input
                            className="input !w-32 text-right"
                            inputMode="decimal"
                            placeholder="—"
                            value={inputs[c.category_id] ?? ""}
                            onChange={(e) => setInputs({ ...inputs, [c.category_id]: e.target.value })}
                            onBlur={() => saveBudget(c.category_id)}
                            onKeyDown={(e) => { if (e.key === "Enter") saveBudget(c.category_id); }}
                          />
                        </td>
                        <td className="td text-right tabular-nums">{b ? fmtMoney(b.spent_minor, currency) : "—"}</td>
                        <td className={`td text-right tabular-nums ${b && b.remaining_minor < 0 ? "text-rose-600" : ""}`}>{b ? fmtMoney(b.remaining_minor, currency) : "—"}</td>
                        <td className="td text-right tabular-nums">{b ? fmtMoney(b.projected_month_end_minor, currency) : "—"}</td>
                        <td className="td">
                          {b && b.budget_amount_minor > 0 ? (
                            <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                              <div className={`h-full ${b.over_budget ? "bg-rose-500" : "bg-indigo-500"}`} style={{ width: `${Math.min(100, pct)}%` }} />
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">no budget</span>
                          )}
                        </td>
                        <td className="td text-right">
                          {b && <button className="text-xs text-rose-500 hover:underline" onClick={() => removeBudget(b.budget_id)}>Remove</button>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-slate-500">Budgets are saved when you leave the input or press Enter. Savings/investment categories are tracked separately from consumption budgets.</p>
          </Card>
        </>
      )}
    </div>
  );
}
