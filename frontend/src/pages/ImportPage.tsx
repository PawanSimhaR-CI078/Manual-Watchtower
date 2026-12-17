import { useCallback, useEffect, useState } from "react";
import { FileUp, Upload } from "lucide-react";
import { api } from "../api";
import { Badge, Card, Empty, ErrorBox, PageHeader } from "../components/ui";

export function ImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<any | null>(null);
  const [policy, setPolicy] = useState("skip");
  const [result, setResult] = useState<any | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    try {
      setHistory(await api.get("/imports"));
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  async function runPreview(e: React.FormEvent) {
    e.preventDefault();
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

  async function commit() {
    if (!preview?.file_hash) return;
    if (!window.confirm(`Apply this import with conflict policy "${policy}"? Existing manual rows are never overwritten.`)) return;
    setError("");
    setBusy(true);
    try {
      setResult(await api.post("/imports/historical/commit", { file_hash: preview.file_hash, conflict_policy: policy }));
      await loadHistory();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const actionColor: Record<string, string> = { insert: "#dcfce7", update: "#fef3c7", skip: "#fee2e2", unchanged: "#e2e8f0" };

  return (
    <div>
      <PageHeader title="Import historical data" subtitle="One-time JSON seed loader: validate → preview → commit atomically. Never runs automatically." />
      <ErrorBox message={error} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Card>
          <form onSubmit={runPreview} className="space-y-3">
            <div>
              <label className="label">Seed file (.json)</label>
              <input
                type="file"
                accept=".json,application/json"
                className="input"
                onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); setResult(null); }}
                required
              />
            </div>
            <button className="btn-primary" type="submit" disabled={!file || busy}><Upload size={16} /> {busy ? "Working…" : "Preview (no writes)"}</button>
            <p className="text-xs text-slate-500">Aggregate durations only. No punch timestamps are created. The seed file is stored inside the local app data folder and is never committed.</p>
          </form>
        </Card>

        <Card>
          <h2 className="mb-3 flex items-center gap-2 font-semibold"><FileUp size={17} /> Import history</h2>
          {history.length === 0 ? (
            <Empty>No imports yet.</Empty>
          ) : (
            <div className="max-h-72 overflow-auto">
              <table className="w-full">
                <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">#</th><th className="th">File</th><th className="th">Status</th><th className="th text-right">Total</th><th className="th text-right">Ins</th><th className="th text-right">Upd</th><th className="th text-right">Skip</th></tr></thead>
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

      {preview && (
        <Card className="mt-5">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">Preview</h2>
            <Badge bg="#e0e7ff">total {preview.total}</Badge>
            <Badge bg="#dcfce7">insert {preview.inserted}</Badge>
            <Badge bg="#fef3c7">update {preview.updated}</Badge>
            <Badge bg="#e2e8f0">unchanged {preview.unchanged}</Badge>
            {preview.errors?.length > 0 && <Badge bg="#fee2e2">errors {preview.errors.length}</Badge>}
            <div className="ml-auto flex items-center gap-2">
              <select className="input !w-auto" value={policy} onChange={(e) => setPolicy(e.target.value)} aria-label="Conflict policy">
                <option value="skip">Conflict policy: skip differing rows</option>
                <option value="overwrite">Conflict policy: overwrite loader rows</option>
              </select>
              <button className="btn-primary" onClick={commit} disabled={busy || !preview.file_hash || preview.errors?.length > 0}>
                {busy ? "Applying…" : "Commit import"}
              </button>
            </div>
          </div>
          {preview.file_hash && <p className="mb-3 break-all font-mono text-xs text-slate-500">SHA-256 {preview.file_hash}</p>}
          {preview.errors?.length > 0 && (
            <div className="mb-3 max-h-40 overflow-auto rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {preview.errors.slice(0, 30).map((e: any, i: number) => <div key={i}>{typeof e === "string" ? e : `${e.where || ""}: ${e.message || JSON.stringify(e)}`}</div>)}
            </div>
          )}
          {preview.warnings?.length > 0 && (
            <div className="mb-3 text-xs text-amber-600">{preview.warnings.length} warning(s)</div>
          )}
          {preview.rows?.length > 0 && (
            <div className="max-h-96 overflow-auto">
              <table className="w-full">
                <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">Date</th><th className="th">Status</th><th className="th">Action</th><th className="th">Flags</th><th className="th text-right">Floor 2</th><th className="th text-right">Combined</th><th className="th text-right">Span</th></tr></thead>
                <tbody>
                  {preview.rows.map((r: any) => (
                    <tr key={r.date} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                      <td className="td tabular-nums">{r.date}</td>
                      <td className="td">{r.status_label || r.status_code}</td>
                      <td className="td"><Badge bg={actionColor[r.action] || "#e2e8f0"}>{r.action}</Badge></td>
                      <td className="td text-xs text-amber-600">{r.flags?.join(", ") || ""}</td>
                      <td className="td text-right tabular-nums">{r.floor_2_display ?? (r.floor_2_seconds === null ? "—" : r.floor_2_seconds)}</td>
                      <td className="td text-right tabular-nums">{r.combined_floor_display ?? (r.combined_floor_seconds === null ? "—" : r.combined_floor_seconds)}</td>
                      <td className="td text-right tabular-nums">{r.total_span_display ?? (r.total_span_seconds === null ? "—" : r.total_span_seconds)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {result && (
        <Card className="mt-5">
          <div className="flex flex-wrap items-center gap-3">
            <Badge bg={result.status === "COMPLETED" ? "#dcfce7" : "#fee2e2"}>{result.status}</Badge>
            <span className="text-sm">Import #{result.import_id}: {result.inserted} inserted, {result.updated} updated, {result.unchanged} unchanged of {result.total}.</span>
          </div>
        </Card>
      )}
    </div>
  );
}
