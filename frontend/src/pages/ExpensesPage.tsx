import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "../api";
import { Badge, Card, Empty, ErrorBox, Modal, PageHeader, Spinner } from "../components/ui";
import { fmtMoney, parseMoneyToMinor, todayIso } from "../lib/format";

interface ExpForm {
  expense_id?: number;
  expense_date: string;
  category_id: number | "";
  payment_method_id: number | "";
  title: string;
  amount: string;
  notes: string;
}

export function ExpensesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [categories, setCategories] = useState<any[]>([]);
  const [methods, setMethods] = useState<any[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState<ExpForm | null>(null);
  const [formError, setFormError] = useState("");
  const pageSize = 50;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const p = new URLSearchParams();
      if (from) p.set("from", from);
      if (to) p.set("to", to);
      if (categoryId) p.set("category_id", categoryId);
      if (q) p.set("q", q);
      p.set("page", String(page));
      p.set("page_size", String(pageSize));
      const res = await api.get(`/expenses?${p}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [from, to, categoryId, q, page]);

  useEffect(() => {
    api.get("/settings").then((s) => setCurrency(s.default_currency)).catch(() => {});
    api.get("/categories").then(setCategories).catch(() => {});
    api.get("/payment-methods").then(setMethods).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);

  function openCreate() {
    setFormError("");
    setForm({
      expense_date: todayIso(),
      category_id: categories[0]?.category_id ?? "",
      payment_method_id: methods[0]?.payment_method_id ?? "",
      title: "",
      amount: "",
      notes: "",
    });
  }

  function openEdit(e: any) {
    setFormError("");
    setForm({
      expense_id: e.expense_id,
      expense_date: e.expense_date,
      category_id: e.category_id,
      payment_method_id: e.payment_method_id,
      title: e.title,
      amount: (e.amount_minor / 100).toFixed(2),
      notes: e.notes || "",
    });
  }

  async function save(ev: React.FormEvent) {
    ev.preventDefault();
    if (!form) return;
    setFormError("");
    try {
      const amount_minor = parseMoneyToMinor(form.amount);
      if (amount_minor <= 0) throw new Error("Amount must be greater than zero");
      const body = {
        expense_date: form.expense_date,
        category_id: form.category_id,
        payment_method_id: form.payment_method_id,
        title: form.title,
        amount_minor,
        currency_code: currency,
        notes: form.notes || null,
      };
      if (form.expense_id) await api.patch(`/expenses/${form.expense_id}`, body);
      else await api.post("/expenses", body);
      setForm(null);
      await load();
    } catch (e: any) {
      setFormError(e.message + (e.details ? ` — ${JSON.stringify(e.details)}` : ""));
    }
  }

  async function remove(id: number, title: string) {
    if (!window.confirm(`Delete expense “${title}”?`)) return;
    try {
      await api.delete(`/expenses/${id}?confirm=true`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const typeColor: Record<string, string> = { NEED: "#0ea5e9", WANT: "#ec4899", SAVINGS_INVESTMENT: "#22c55e" };

  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle="Amounts stored as integer minor units (paise) — never floats"
        actions={<button className="btn-primary" onClick={openCreate}><Plus size={16} /> Add expense</button>}
      />
      <ErrorBox message={error} />
      <Card>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div><label className="label">From</label><input type="date" className="input !w-auto" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} /></div>
          <div><label className="label">To</label><input type="date" className="input !w-auto" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} /></div>
          <div>
            <label className="label">Category</label>
            <select className="input !w-auto" value={categoryId} onChange={(e) => { setPage(1); setCategoryId(e.target.value); }}>
              <option value="">All</option>
              {categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name}</option>)}
            </select>
          </div>
          <div><label className="label">Search</label><input className="input !w-48" placeholder="title or notes" value={q} onChange={(e) => { setPage(1); setQ(e.target.value); }} /></div>
          <span className="ml-auto pb-2 text-xs text-slate-500">{total} expense(s)</span>
        </div>
        {loading ? (
          <Spinner />
        ) : items.length === 0 ? (
          <Empty>No expenses match these filters.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="th">Date</th><th className="th">Title</th><th className="th">Category</th><th className="th">Payment</th><th className="th text-right">Amount</th><th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((e) => (
                  <tr key={e.expense_id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className="td tabular-nums">{e.expense_date}</td>
                    <td className="td font-medium">{e.title}{e.notes && <div className="text-xs font-normal text-slate-500">{e.notes}</div>}</td>
                    <td className="td"><Badge bg={typeColor[e.category_type]} color="#fff">{e.category_name}</Badge></td>
                    <td className="td text-slate-500">{e.payment_method_name}</td>
                    <td className="td text-right font-medium tabular-nums">{fmtMoney(e.amount_minor, e.currency_code)}</td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        <button className="rounded p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700" onClick={() => openEdit(e)} title="Edit"><Pencil size={15} /></button>
                        <button className="rounded p-1.5 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40" onClick={() => remove(e.expense_id, e.title)} title="Delete"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="mt-4 flex items-center justify-end gap-2 text-sm">
            <button className="btn-ghost !py-1" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
            <span className="text-slate-500">Page {page} / {pages}</span>
            <button className="btn-ghost !py-1" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        )}
      </Card>

      {form && (
        <Modal title={form.expense_id ? "Edit expense" : "Add expense"} onClose={() => setForm(null)}>
          <ErrorBox message={formError} />
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div><label className="label">Date</label><input type="date" className="input" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} required /></div>
              <div><label className="label">Amount ({currency})</label><input className="input" inputMode="decimal" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required /></div>
            </div>
            <div>
              <label className="label">Title</label>
              <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={120} required />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Category</label>
                <select className="input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: Number(e.target.value) })} required>
                  {categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.category_name} ({c.category_type.replaceAll("_", " ").toLowerCase()})</option>)}
                </select>
              </div>
              <div>
                <label className="label">Payment method</label>
                <select className="input" value={form.payment_method_id} onChange={(e) => setForm({ ...form, payment_method_id: Number(e.target.value) })} required>
                  {methods.map((m) => <option key={m.payment_method_id} value={m.payment_method_id}>{m.method_name}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="label">Notes</label>
              <textarea className="input" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancel</button>
              <button type="submit" className="btn-primary">{form.expense_id ? "Save changes" : "Add expense"}</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
