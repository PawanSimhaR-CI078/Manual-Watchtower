import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "../api";
import { ErrorBox } from "./ui";
import { fmtMoney, parseMoneyToMinor, todayIso } from "../lib/format";

interface QuickRow {
  key: number;
  expense_date: string;
  title: string;
  amount: string;
  category_id: number | "";
  payment_method_id: number | "";
  notes: string;
}

let rowSeq = 0;
function newRow(categoryId: number | "", methodId: number | ""): QuickRow {
  rowSeq += 1;
  return {
    key: rowSeq,
    expense_date: todayIso(),
    title: "",
    amount: "",
    category_id: categoryId,
    payment_method_id: methodId,
    notes: "",
  };
}

export function QuickExpenseRows({ onSaved, onCancel }: { onSaved?: () => void; onCancel?: () => void }) {
  const [categories, setCategories] = useState<any[]>([]);
  const [methods, setMethods] = useState<any[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [rows, setRows] = useState<QuickRow[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.get("/categories"), api.get("/payment-methods"), api.get("/settings")])
      .then(([cats, pays, s]) => {
        const activeCats = cats.filter((c: any) => c.is_active);
        const activePays = pays.filter((p: any) => p.is_active);
        setCategories(activeCats);
        setMethods(activePays);
        setCurrency(s.default_currency);
        setRows([newRow(activeCats[0]?.category_id ?? "", activePays[0]?.payment_method_id ?? "")]);
      })
      .catch((e: any) => setError(e.message));
  }, []);

  function update(key: number, patch: Partial<QuickRow>) {
    setRows((cur) => cur.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function addRow() {
    setRows((cur) => [...cur, newRow(categories[0]?.category_id ?? "", methods[0]?.payment_method_id ?? "")]);
  }

  function removeRow(key: number) {
    setRows((cur) => (cur.length > 1 ? cur.filter((r) => r.key !== key) : cur));
  }

  async function saveAll() {
    setError("");
    setMsg("");
    const filled = rows.filter((r) => r.title.trim() || r.amount.trim());
    if (filled.length === 0) {
      setError("Add at least one expense row.");
      return;
    }
    const payloads: any[] = [];
    for (let i = 0; i < filled.length; i++) {
      const r = filled[i];
      const label = `Row ${i + 1}`;
      if (!r.expense_date) return setError(`${label}: date is required.`);
      if (!r.title.trim()) return setError(`${label}: title is required.`);
      let amount_minor = 0;
      try {
        amount_minor = parseMoneyToMinor(r.amount);
      } catch {
        return setError(`${label}: amount must be a number like 125.50.`);
      }
      if (amount_minor <= 0) return setError(`${label}: amount must be greater than zero.`);
      if (!r.category_id) return setError(`${label}: category is required.`);
      if (!r.payment_method_id) return setError(`${label}: payment method is required.`);
      payloads.push({
        expense_date: r.expense_date,
        title: r.title.trim(),
        amount_minor,
        currency_code: currency,
        category_id: r.category_id,
        payment_method_id: r.payment_method_id,
        notes: r.notes.trim() || null,
      });
    }
    setBusy(true);
    try {
      for (const p of payloads) await api.post("/expenses", p);
      setMsg(`Saved ${payloads.length} expense(s).`);
      setRows([newRow(categories[0]?.category_id ?? "", methods[0]?.payment_method_id ?? "")]);
      onSaved?.();
    } catch (e: any) {
      setError(`${e.message}. Rows saved before this error remain saved — check the list before retrying.`);
      onSaved?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <ErrorBox message={error} />
      {msg && (
        <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          {msg}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800">
              <th className="th">Date</th>
              <th className="th">Title</th>
              <th className="th text-right">Amount ({currency})</th>
              <th className="th">Category</th>
              <th className="th">Payment</th>
              <th className="th">Notes</th>
              <th className="th"></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <td className="td"><input type="date" className="input !w-36 !py-1.5" value={r.expense_date} onChange={(e) => update(r.key, { expense_date: e.target.value })} /></td>
                <td className="td"><input className="input !py-1.5" placeholder="e.g. Lunch" value={r.title} onChange={(e) => update(r.key, { title: e.target.value })} maxLength={120} /></td>
                <td className="td"><input className="input !w-28 !py-1.5 text-right" inputMode="decimal" placeholder="0.00" value={r.amount} onChange={(e) => update(r.key, { amount: e.target.value })} /></td>
                <td className="td">
                  <select className="input !w-40 !py-1.5" value={r.category_id} onChange={(e) => update(r.key, { category_id: Number(e.target.value) })}>
                    {categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
                  </select>
                </td>
                <td className="td">
                  <select className="input !w-36 !py-1.5" value={r.payment_method_id} onChange={(e) => update(r.key, { payment_method_id: Number(e.target.value) })}>
                    {methods.map((m) => <option key={m.payment_method_id} value={m.payment_method_id}>{m.method_name}</option>)}
                  </select>
                </td>
                <td className="td"><input className="input !w-44 !py-1.5" placeholder="optional" value={r.notes} onChange={(e) => update(r.key, { notes: e.target.value })} /></td>
                <td className="td text-right">
                  <button type="button" className="rounded p-1.5 text-rose-500 hover:bg-rose-100 disabled:opacity-30 dark:hover:bg-rose-900/40" onClick={() => removeRow(r.key)} disabled={rows.length <= 1} title="Remove row" aria-label="Remove row">
                    <Trash2 size={15} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" className="btn-ghost" onClick={addRow}><Plus size={15} /> Add row</button>
        <span className="text-xs text-slate-500">{rows.length} row(s) · {fmtMoney(0, currency).replace(/[\d.,\s]/g, "") || currency} amounts stored as integer paise</span>
        <div className="ml-auto flex gap-2">
          {onCancel && <button type="button" className="btn-ghost" onClick={onCancel} disabled={busy}>Cancel</button>}
          <button type="button" className="btn-primary" onClick={saveAll} disabled={busy}>{busy ? "Saving…" : `Save all (${rows.filter((r) => r.title.trim() || r.amount.trim()).length})`}</button>
        </div>
      </div>
    </div>
  );
}
