import { useCallback, useEffect, useState } from "react";
import { Database, RefreshCw } from "lucide-react";
import { api } from "../api";
import { Badge, Card, Empty, ErrorBox, PageHeader, Spinner } from "../components/ui";

const OPS = [
  ["eq", "="], ["neq", "≠"], ["gt", ">"], ["gte", "≥"], ["lt", "<"], ["lte", "≤"],
  ["contains", "contains"], ["is_null", "is NULL"], ["not_null", "is NOT NULL"],
] as const;

export function InspectorPage() {
  const [tables, setTables] = useState<any[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [detail, setDetail] = useState<any | null>(null);
  const [rows, setRows] = useState<any | null>(null);
  const [page, setPage] = useState(1);
  const [filterCol, setFilterCol] = useState("");
  const [filterOp, setFilterOp] = useState("eq");
  const [filterValue, setFilterValue] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const loadTables = useCallback(async () => {
    try {
      setTables(await api.get("/inspector/tables"));
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { loadTables(); }, [loadTables]);

  const loadTable = useCallback(async () => {
    if (!selected) return;
    setError("");
    setLoading(true);
    try {
      const d = await api.get(`/inspector/tables/${selected}`);
      setDetail(d);
      const p = new URLSearchParams({ page: String(page), page_size: "50" });
      if (filterCol && filterOp) {
        p.set("filter_col", filterCol);
        p.set("filter_op", filterOp);
        if (filterValue !== "" && filterOp !== "is_null" && filterOp !== "not_null") p.set("filter_value", filterValue);
      }
      setRows(await api.get(`/inspector/tables/${selected}/rows?${p}`));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [selected, page, filterCol, filterOp, filterValue]);

  useEffect(() => { loadTable(); }, [loadTable]);

  function pick(name: string) {
    setSelected(name);
    setPage(1);
    setFilterCol("");
    setFilterOp("eq");
    setFilterValue("");
    setDetail(null);
    setRows(null);
  }

  const pages = rows ? Math.max(1, Math.ceil(rows.total / rows.page_size)) : 1;

  return (
    <div>
      <PageHeader title="Database inspector" subtitle="Read-only, allow-listed tables. Sensitive columns (password hashes, policy JSON) are never returned." actions={<button className="btn-ghost" onClick={() => { loadTables(); loadTable(); }}><RefreshCw size={15} /> Refresh</button>} />
      <ErrorBox message={error} />
      <div className="grid gap-5 lg:grid-cols-[240px_1fr]">
        <Card className="!p-2">
          <div className="space-y-0.5">
            {tables.map((t) => (
              <button
                key={t.table}
                onClick={() => pick(t.table)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${selected === t.table ? "bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300" : "hover:bg-slate-100 dark:hover:bg-slate-800"}`}
              >
                <span className="flex items-center gap-2"><Database size={14} />{t.table}</span>
                <span className="text-xs text-slate-500">{t.row_count}</span>
              </button>
            ))}
          </div>
        </Card>

        <div className="min-w-0 space-y-5">
          {!selected ? (
            <Card><Empty>Pick a table to inspect its schema and rows.</Empty></Card>
          ) : loading && !detail ? (
            <Card><Spinner /></Card>
          ) : detail ? (
            <>
              <Card>
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold">{detail.table}</h2>
                  <Badge bg="#e2e8f0">{detail.row_count} rows</Badge>
                  {detail.hidden_columns?.length > 0 && <Badge bg="#fee2e2" color="#991b1b">hidden: {detail.hidden_columns.join(", ")}</Badge>}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px]">
                    <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">Column</th><th className="th">Type</th><th className="th">Not null</th><th className="th">Default</th><th className="th">PK</th></tr></thead>
                    <tbody>
                      {detail.columns.map((c: any) => (
                        <tr key={c.name} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                          <td className="td font-mono text-xs">{c.name}</td>
                          <td className="td text-xs text-slate-500">{c.type || "—"}</td>
                          <td className="td text-xs">{c.notnull ? "yes" : "no"}</td>
                          <td className="td font-mono text-xs text-slate-500">{c.default ?? "—"}</td>
                          <td className="td text-xs">{c.pk ? "yes" : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
                  <span>Indexes: {detail.indexes?.map((i: any) => `${i.name}${i.unique ? " (unique)" : ""} [${i.columns.join(", ")}]`).join("; ") || "none"}</span>
                  <span>Foreign keys: {detail.foreign_keys?.map((f: any) => `${f.from} → ${f.to_table}.${f.to_column}`).join("; ") || "none"}</span>
                  <span>Triggers: {detail.triggers?.length ? detail.triggers.map((t: any) => t.name).join(", ") : "none"}</span>
                </div>
              </Card>

              <Card>
                <div className="mb-3 flex flex-wrap items-end gap-2">
                  <div>
                    <label className="label">Filter column</label>
                    <select className="input !w-auto" value={filterCol} onChange={(e) => { setFilterCol(e.target.value); setPage(1); }}>
                      <option value="">No filter</option>
                      {detail.columns.map((c: any) => <option key={c.name} value={c.name}>{c.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Operator</label>
                    <select className="input !w-auto" value={filterOp} onChange={(e) => { setFilterOp(e.target.value); setPage(1); }}>
                      {OPS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Value</label>
                    <input className="input !w-44" value={filterValue} disabled={filterOp === "is_null" || filterOp === "not_null"} onChange={(e) => { setFilterValue(e.target.value); setPage(1); }} />
                  </div>
                  <button className="btn-ghost" onClick={() => { setFilterCol(""); setFilterValue(""); setPage(1); }}>Clear</button>
                  {rows && <span className="ml-auto pb-2 text-xs text-slate-500">{rows.total} matching row(s)</span>}
                </div>
                {rows && rows.items.length ? (
                  <div className="max-h-[480px] overflow-auto">
                    <table className="w-full">
                      <thead className="sticky top-0 bg-white dark:bg-slate-900">
                        <tr className="border-b border-slate-200 dark:border-slate-800">
                          {rows.columns.map((c: string) => <th key={c} className="th font-mono">{c}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.items.map((r: any, i: number) => (
                          <tr key={i} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                            {rows.columns.map((c: string) => (
                              <td key={c} className="td max-w-64 truncate font-mono text-xs" title={r[c] ?? "NULL"}>{r[c] === null ? <span className="text-slate-400">NULL</span> : r[c]}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <Empty>No rows match.</Empty>
                )}
                {pages > 1 && (
                  <div className="mt-3 flex items-center justify-end gap-2 text-sm">
                    <button className="btn-ghost !py-1" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button>
                    <span className="text-slate-500">Page {page} / {pages}</span>
                    <button className="btn-ghost !py-1" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
                  </div>
                )}
              </Card>
            </>
          ) : (
            <Card><Spinner /></Card>
          )}
        </div>
      </div>
    </div>
  );
}
