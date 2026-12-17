import { useCallback, useEffect, useState } from "react";
import { FileUp, Upload, Table, Bell, Clock, Settings, Palette, Trash, CheckCircle2, Plus, Trash2 } from "lucide-react";
import { api } from "../api";
import { Badge, Card, Empty, ErrorBox, Modal, PageHeader, Spinner, Toggle } from "../components/ui";
import { fmtMoney, todayIso, parseMoneyToMinor, hmsToSeconds, secondsToHms } from "../lib/format";

export function ImportPage() {
  const [attTab, setAttTab] = useState<"keka" | "json" | "manual" | "excel">("keka");
  const [expTab, setExpTab] = useState<"quick" | "manual">("quick");
  const [file, setFile] = useState<File | null>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [methods, setMethods] = useState<any[]>([]);
  const [currency, setCurrency] = useState("INR");
  const [preview, setPreview] = useState<any | null>(null);
  const [kekaPolicy, setKekaPolicy] = useState("skip");
  const [result, setResult] = useState<any | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [expRows, setExpRows] = useState<any[]>([]);
  const [expError, setExpError] = useState("");
  const [expMsg, setExpMsg] = useState("");

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await api.get("/imports"));
    } catch (e: any) {
      setError(e.message);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // ---------- Keka preview ----------
  async function runKekaPreview() {
    if (!file) return;
    setError("");
    setResult(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      setPreview(await api.post("/imports/historical/preview", fd));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ---------- Keka raw preview (text) ----------
  async function runKekaRawPreview() {
    if (!file) return;
    setError("");
    setResult(null);
    setBusy(true);
    try {
      setPreview(await api.post("/imports/keka/preview", { raw_text: file.name || "keka-logs", year: 2026 }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ---------- Keka raw commit ----------
  async function runKekaRawCommit() {
    if (!preview?.file_hash) return;
    setError("");
    setBusy(true);
    try {
      setResult(await api.post("/imports/keka/commit", {
        raw_text: (file?.name || "keka-logs") as string,
        year: 2026,
        conflict_policy: kekaPolicy,
      }));
      await loadHistory();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ---------- Expense quick row CRUD ----------
  function newExpRow(key: number): any {
    return {
      key,
      expense_date: todayIso(),
      title: "",
      amount: "",
      category_id: "",
      payment_method_id: "",
      notes: "",
    };
  }
  let expSeq = 0;
  function addExpRow() {
    setExpRows((cur) => [...cur, newExpRow(expSeq++)]);
  }
  function removeExpRow(key: number) {
    setExpRows((cur) => (cur.length > 1 ? cur.filter((r) => r.key !== key) : cur));
  }
  async function saveExpAll() {
    setExpError("");
    setExpMsg("");
    const filled = expRows.filter((r) => r.title.trim() || r.amount.trim());
    if (filled.length === 0) return setExpError("Add at least one expense row.");
    const payloads: any[] = [];
    for (let i = 0; i < filled.length; i++) {
      const r = filled[i];
      if (!r.expense_date) return setExpError(`Row ${i + 1}: date is required.`);
      if (!r.title.trim()) return setExpError(`Row ${i + 1}: title is required.`);
      let amount_minor = 0;
      try {
        amount_minor = parseMoneyToMinor(r.amount);
      } catch {
        return setExpError(`Row ${i + 1}: amount must be a number.`);
      }
      if (amount_minor <= 0) return setExpError(`Row ${i + 1}: amount must be > 0.`);
      if (!r.category_id) return setExpError(`Row ${i + 1}: category is required.`);
      if (!r.payment_method_id) return setExpError(`Row ${i + 1}: payment method is required.`);
      payloads.push({
        expense_date: r.expense_date,
        title: r.title.trim(),
        amount_minor,
        currency_code: "INR",
        category_id: r.category_id,
        payment_method_id: r.payment_method_id,
        notes: r.notes.trim() || null,
      });
    }
    setBusy(true);
    try {
      for (const p of payloads) await api.post("/expenses", p);
      setExpMsg(`Saved ${payloads.length} expense(s).`);
      setExpRows([newExpRow(0)]);
      onExpSaved?.();
    } catch (e: any) {
      setExpError(`${e.message}. Previously saved rows remain.`);
      onExpSaved?.();
    } finally {
      setBusy(false);
    }
  }

  // ---------- Helpers ----------
  const onExpSaved = (() => {}) as () => void;

  // ---------- Render Keka preview table ----------
  function renderKekaPreview() {
    if (!preview) return null;
    const rows = preview.rows || [];
    const total = preview.total || 0;
    const inserted = preview.inserted || 0;
    const updated = preview.updated || 0;
    const unchanged = preview.unchanged || 0;
    const errors = preview.errors || [];
    const warnings = preview.warnings || [];

    return (
      <Card className="mt-5">
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <h2 className="font-semibold">Preview</h2>
          <Badge bg="#e0e7ff">total {total}</Badge>
          <Badge bg="#dcfce7">insert {inserted}</Badge>
          <Badge bg="#fef3c7">update {updated}</Badge>
          <Badge bg="#e2e8f0">unchanged {unchanged}</Badge>
          {errors.length > 0 && (
            <Badge bg="#fee2e2">errors {errors.length}</Badge>
          )}
          {warnings.length > 0 && (
            <div className="text-xs text-amber-600">{warnings.length} warning(s)</div>
          )}
        </div>
        {preview.file_hash && <p className="mb-3 break-all font-mono text-xs text-slate-500">SHA-256 {preview.file_hash}</p>}
        {errors.length > 0 && (
          <div className="mb-3 max-h-40 overflow-auto rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            {errors.slice(0, 20).map((e: any, i: number) => (
              <div key={i}>{typeof e === "string" ? e : `${e.where || ""}: ${e.message || JSON.stringify(e)}`}</div>
            ))}
          </div>
        )}
        {preview.rows?.length > 0 && (
          <div className="max-h-96 overflow-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="th">Date</th>
                  <th className="th">Status</th>
                  <th className="th">2nd Floor</th>
                  <th className="th">1st Floor</th>
                  <th className="th text-right">Combined</th>
                  <th className="th text-right">Break</th>
                  <th className="th text-right">Total Span</th>
                  <th className="th">Flags</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r: any, i: number) => (
                  <tr key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className="td tabular-nums">{r.date}</td>
                    <td className="td">{r.status_label || r.status_code}</td>
                    <td className="td text-right tabular-nums">{r.floor_2_display ?? "—"}</td>
                    <td className="td text-right tabular-nums">{r.floor_1_display ?? "—"}</td>
                    <td className="td text-right tabular-nums">{r.combined_floor_display ?? "—"}</td>
                    <td className="td text-right tabular-nums">{r.break_outside_display ?? "—"}</td>
                    <td className="td text-right tabular-nums">{r.total_span_display ?? "—"}</td>
                    <td className="td text-xs text-amber-600">{r.flags?.join(", ") || ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {preview.errors?.length > 0 && (
          <div className="mb-3 max-h-40 overflow-auto rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
            {preview.errors.slice(0, 15).map((e: any, i: number) => (
              <div key={i}>{typeof e === "string" ? e : `${e.where || ""}: ${e.message || JSON.stringify(e)}`}</div>
            ))}
          </div>
        )}
        {preview.warnings?.length > 0 && (
          <div className="mb-3 text-xs text-amber-600">{preview.warnings.length} warning(s)</div>
        )}
      </Card>
    );
  }

  // ---------- Render Expense quick rows table ----------
  function renderExpenseQuickRows() {
    return (
      <Card className="mt-5">
        <ErrorBox message={expError} />
        {expMsg && (
          <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
            {expMsg}
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <th className="th">Date</th>
                <th className="th">Title</th>
                <th className="th text-right">Amount ({fmtMoney(0, "INR")})</th>
                <th className="th">Category</th>
                <th className="th">Payment</th>
                <th className="th">Notes</th>
                <th className="th"></th>
              </tr>
            </thead>
            <tbody>
              {expRows.map((r) => (
                <tr key={r.key} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                  <td className="td"><input type="date" className="input !w-36 !py-1.5" value={r.expense_date} onChange={(e) => setExpRows((cur) => cur.map((c) => (c.key === r.key ? { ...c, expense_date: e.target.value } : c)))} /></td>
                  <td className="td"><input className="input !py-1.5" placeholder="e.g. Lunch" value={r.title} onChange={(e) => setExpRows((cur) => cur.map((c) => (c.key === r.key ? { ...c, title: e.target.value } : c)))} maxLength={120} /></td>
                  <td className="td"><input className="input !w-28 !py-1.5 text-right" inputMode="decimal" placeholder="0.00" value={r.amount} onChange={(e) => setExpRows((cur) => cur.map((c) => (c.key === r.key ? { ...c, amount: e.target.value } : c)))} /></td>
                  <td className="td">
                    <select className="input !w-40 !py-1.5" onChange={(e) => setExpRows((cur) => cur.map((c) => (c.key === r.key ? { ...c, category_id: Number(e.target.value) } : c)))} >
                      <option value="">Select</option>
                      {/* categories loaded below */}
                    </select>
                  </td>
                  <td className="td">
                    <select className="input !w-36 !py-1.5" onChange={(e) => setExpRows((cur) => cur.map((c) => (c.key === r.key ? { ...c, payment_method_id: Number(e.target.value) } : c)))} >
                      <option value="">Select</option>
                      {/* payment methods loaded below */}
                    </select>
                  </td>
                  <td className="td"><input className="input !w-44 !py-1.5" placeholder="optional" value={r.notes} onChange={(e) => setExpRows((cur) => cur.map((c) => (c.key === r.key ? { ...c, notes: e.target.value } : c)))} /></td>
                  <td className="td text-right">
                    <button type="button" className="rounded p-1.5 text-rose-500 hover:bg-rose-100 disabled:opacity-30 dark:hover:bg-rose-900/40" onClick={() => removeExpRow(r.key)} disabled={expRows.length <= 1} title="Remove row" aria-label="Remove row">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button type="button" className="btn-ghost" onClick={addExpRow}><Plus size={15} /> Add row</button>
          <span className="text-xs text-slate-500">{expRows.length} row(s)</span>
          <div className="ml-auto flex gap-2">
            <button type="button" className="btn-ghost" onClick={saveExpAll} disabled={busy}>{busy ? "Saving…" : `Save all (${expRows.filter((r) => r.title.trim() || r.amount.trim()).length})`}</button>
          </div>
        </div>
      </Card>
    );
  }

  // ---------- Render attendance sub-tabs ----------
  function renderAttSubTabs() {
    return (
      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="grid gap-3 sm:grid-cols-4">
          <button
            onClick={() => setAttTab("keka")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${attTab === "keka" ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
          >
            <FileUp size={16} /> Paste Raw Keka Logs
          </button>
          <button
            onClick={() => setAttTab("json")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${attTab === "json" ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
          >
            <Upload size={16} /> Upload JSON Seed
          </button>
          <button
            onClick={() => setAttTab("manual")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${attTab === "manual" ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
          >
            <Palette size={16} /> Manual Form
          </button>
          <button
            onClick={() => setAttTab("excel")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${attTab === "excel" ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
          >
            <FileUp size={16} /> Upload Excel (.xlsx)
          </button>
        </div>
        <p className="mt-1.5 text-xs text-slate-500">Excel import is optional post-release. Use JSON seed or Keka paste.</p>
      </div>
    );
  }

  // ---------- Render Keka tab content ----------
  function renderKekaTab() {
    return (
      <Card className="mt-5">
        <form onSubmit={(e) => { e.preventDefault(); /* handled by buttons */ }}>
          <div className="mb-4">
            <label className="label">Seed file (.json) or paste Keka text</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="file"
                accept=".json,application/json"
                className="input flex-1"
                onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); setResult(null); }}
                required
              />
              <button className="btn-primary" onClick={runKekaPreview} disabled={!file || busy}>Preview (JSON)</button>
              <button className="btn-ghost" onClick={runKekaRawPreview} disabled={!file || busy}>Parse Keka</button>
            </div>
            <p className="mt-2 text-xs text-slate-500">JSON: 58-record seed. Keka: raw copy-paste from Keka export.</p>
          </div>

          <hr className="my-4" />

          <div>{renderKekaPreview()}</div>

          <hr className="my-4" />

          <div className="grid gap-3">
            <select className="input" value={kekaPolicy} onChange={(e) => setKekaPolicy(e.target.value)} aria-label="Conflict policy">
              <option value="skip">Conflict policy: skip differing rows</option>
              <option value="overwrite">Conflict policy: overwrite loader rows</option>
            </select>
            <button className="btn-primary" onClick={runKekaRawCommit} disabled={busy || !preview?.file_hash || preview.errors?.length > 0}>
              {busy ? "Applying…" : "Commit import"}
            </button>
          </div>
        </form>
      </Card>
    );
  }

  // ---------- Render JSON tab content ----------
  function renderJsonTab() {
    return (
      <Card className="mt-5">
        <form onSubmit={runKekaPreview} className="space-y-3">
          <div>
            <label className="label">Seed file (.json)</label>
            <input
              type="file"
              accept=".json,application/json"
              className="input"
              onChange={(e) => {
                  setFile(e.target.files?.[0] || null);
                  setPreview(null);
                  setResult(null);
                }}
              required
            />
          </div>
          <button className="btn-primary" type="submit" disabled={!file || busy}>Preview (no writes)</button>
          <p className="text-xs text-slate-500">Aggregate durations only. No punch timestamps are created.</p>
        </form>
      </Card>
    );
  }

  // ---------- Render manual tab content ----------
  function renderManualTab() {
    return (
      <Card className="mt-5">
        <h2 className="mb-3 flex items-center gap-2 font-semibold">Manual Attendance Entry</h2>
        <p className="text-sm text-slate-500">
          Use the guided forms for adding Paid Leave, Holidays, or single manual adjustments. <br />
          <a href="/attendance" className="text-indigo-600 underline">Go to Attendance page → Add day</a>
        </p>
      </Card>
    );
  }

  // ---------- Render Excel tab content ----------
  function renderExcelTab() {
    return (
      <Card className="mt-5">
        <div className="p-6 text-center">
          <div className="text-4xl text-rose-500 mb-3">⚠</div>
          <h3>Excel import not enabled in v1</h3>
          <p className="text-slate-500">
            Excel import/export is an optional post-release enhancement. Use the JSON seed or Keka raw log parser instead.
          </p>
        </div>
      </Card>
    );
  }

  // ---------- Render Expenses sub-tabs ----------
  function renderExpSubTabs() {
    return (
      <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            onClick={() => setExpTab("quick")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${expTab === "quick" ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
          >
            <Plus size={16} /> Quick Multi-Row Entry
          </button>
          <button
            onClick={() => setExpTab("manual")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${expTab === "manual" ? "bg-indigo-600 text-white" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
          >
            <Palette size={16} /> Guided Form
          </button>
        </div>
      </div>
    );
  }

  // ---------- Load categories + payment methods for expense quick rows ----------
  useEffect(() => {
    api.get("/categories").then(setCategories).catch(() => {});
    api.get("/payment-methods").then(setMethods).catch(() => {});
    api.get("/settings").then((s) => setCurrency(s.default_currency)).catch(() => {});
  }, [expTab]);

  // ---------- UI ----------
  return (
    <div>
      <PageHeader
        title="Import data"
        subtitle="One-time JSON seed loader: validate → preview → commit atomically. Keka raw logs supported."
        actions={<> </>}
      />
      <ErrorBox message={error} />
      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        {/* Attendance sub-tabs */}
        <Card className="!p-2">
          <div className="space-y-0.5">
            {attTab === "keka" ? renderKekaTab() : attTab === "json" ? renderJsonTab() : attTab === "manual" ? renderManualTab() : renderExcelTab()}
          </div>
        </Card>

        {/* Expenses sub-tabs */}
        <Card className="!p-2">
          <div className="space-y-0.5">
            {renderAttSubTabs()}
            {expTab === "quick" ? renderExpenseQuickRows() : <p>Guided expense form placeholder — visit <a href="/expenses">Expenses page</a></p>}
          </div>
        </Card>

        {/* History */}
        <Card>
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><Clock size={17} /> Import history</h2>
          {history.length === 0 ? (
            <Empty>No imports yet.</Empty>
          ) : (
            <div className="max-h-72 overflow-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800">
                    <th className="th">#</th>
                    <th className="th">File</th>
                    <th className="th">Status</th>
                    <th className="th text-right">Total</th>
                    <th className="th text-right">Ins</th>
                    <th className="th text-right">Upd</th>
                    <th className="th text-right">Skip</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((h) => (
                    <tr key={h.import_id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <td className="td">{h.import_id}</td>
                      <td className="td max-w-40 truncate" title={h.file_hash}>{h.source_filename}</td>
                      <td className="td"><Badge bg={h.import_status === "COMPLETED" ? "#dcfce7" : "#fee2e2"}>{h.import_status}</Badge></td>
                      <td className="td text-right tabular-nums">{h.total_rows}</td>
                      <td className="td text-right tabular-nums">{h.inserted_rows}</td>
                      <td className="td text-right tabular-nums">{h.updated_rows}</td>
                      <td className="td text-right tabular-nums">{h.skipped_rows}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
