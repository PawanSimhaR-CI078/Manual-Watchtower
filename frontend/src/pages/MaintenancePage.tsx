import { useCallback, useEffect, useState } from "react";
import { Archive, CheckCircle2, RotateCcw, ShieldCheck } from "lucide-react";
import { api, setCsrf } from "../api";
import { Badge, Card, Empty, ErrorBox, Modal, PageHeader } from "../components/ui";

export function MaintenancePage() {
  const [info, setInfo] = useState<any | null>(null);
  const [backups, setBackups] = useState<any[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");

  const load = useCallback(async () => {
    try {
      const [i, b] = await Promise.all([api.get("/maintenance/info"), api.get("/maintenance/backups")]);
      setInfo(i);
      setBackups(b);
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function createBackup() {
    setError(""); setMsg(""); setBusy(true);
    try {
      const r = await api.post("/maintenance/backups");
      setMsg(`Backup ${r.filename} created (${(r.size_bytes / 1024).toFixed(1)} KB).`);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(name: string) {
    setError(""); setMsg("");
    try {
      const r = await api.post(`/maintenance/backups/${encodeURIComponent(name)}/verify`);
      setMsg(`Integrity check for ${name}: ${r.integrity}`);
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function restore() {
    if (!restoreTarget) return;
    setError(""); setMsg("");
    if (confirmText !== "RESTORE") {
      setError('Type RESTORE exactly to confirm.');
      return;
    }
    setBusy(true);
    try {
      const r = await api.post("/maintenance/restore", { filename: restoreTarget, confirm: confirmText });
      setMsg(`Restored from ${r.restored_from}. Safety backup: ${r.safety_backup}. You will need to sign in again.`);
      setRestoreTarget(null);
      setConfirmText("");
      // Restore swapped the DB; force a fresh sign-in.
      setTimeout(() => {
        setCsrf("");
        window.location.reload();
      }, 1200);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Maintenance"
        subtitle="SQLite online backups, integrity verification and restore"
        actions={<button className="btn-primary" onClick={createBackup} disabled={busy}><Archive size={16} /> Create backup</button>}
      />
      <ErrorBox message={error} />
      {msg && <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">{msg}</div>}

      {info && (
        <div className="mb-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card><div className="text-xs text-slate-500">Application</div><div className="mt-1 font-semibold">{info.app} v{info.version}</div></Card>
          <Card><div className="text-xs text-slate-500">Environment</div><div className="mt-1 font-semibold capitalize">{info.environment}</div></Card>
          <Card><div className="text-xs text-slate-500">Database file</div><div className="mt-1 break-all text-sm font-medium">{info.database}</div></Card>
          <Card><div className="text-xs text-slate-500">Size / last backup</div><div className="mt-1 text-sm font-medium">{(info.database_size_bytes / 1024).toFixed(1)} KB · {info.last_backup || "none"}</div></Card>
        </div>
      )}

      <Card>
        <h2 className="mb-3 flex items-center gap-2 font-semibold"><ShieldCheck size={17} /> Backups</h2>
        {backups.length === 0 ? (
          <Empty>No backups yet. Create one before any risky change.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px]">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">File</th><th className="th">Created</th><th className="th text-right">Size</th><th className="th">Integrity</th><th className="th"></th></tr></thead>
              <tbody>
                {backups.map((b) => (
                  <tr key={b.filename} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className="td font-mono text-xs">{b.filename}</td>
                    <td className="td text-slate-500">{b.created_at.replace("T", " ")}</td>
                    <td className="td text-right tabular-nums">{(b.size_bytes / 1024).toFixed(1)} KB</td>
                    <td className="td"><Badge bg={b.integrity === "ok" ? "#dcfce7" : "#fee2e2"} color={b.integrity === "ok" ? "#166534" : "#991b1b"}>{b.integrity}</Badge></td>
                    <td className="td">
                      <div className="flex justify-end gap-2">
                        <button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => verify(b.filename)}><CheckCircle2 size={13} /> Verify</button>
                        <button className="btn-ghost !px-2.5 !py-1 text-xs" onClick={() => { setRestoreTarget(b.filename); setConfirmText(""); setError(""); setMsg(""); }}><RotateCcw size={13} /> Restore</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {restoreTarget && (
        <Modal title="Restore backup" onClose={() => setRestoreTarget(null)}>
          <div className="space-y-4 text-sm">
            <p>Restoring <span className="font-mono font-semibold">{restoreTarget}</span> replaces the live database. A safety backup is created first automatically.</p>
            <div>
              <label className="label">Type RESTORE to confirm</label>
              <input className="input" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} placeholder="RESTORE" autoFocus />
            </div>
            <div className="flex justify-end gap-2">
              <button className="btn-ghost" onClick={() => setRestoreTarget(null)}>Cancel</button>
              <button className="btn-danger" disabled={busy || confirmText !== "RESTORE"} onClick={restore}>Restore now</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
