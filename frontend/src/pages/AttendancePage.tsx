import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2, Clock, RotateCcw } from "lucide-react";
import { api } from "../api";
import { Badge, Card, Empty, ErrorBox, Modal, PageHeader, Spinner } from "../components/ui";
import { fmtDuration, hmsToSeconds, secondsToHms, todayIso } from "../lib/format";

interface DayForm {
  log_date: string;
  status_code: string;
  floor_2: string;
  floor_1: string;
  combined_floor: string;
  break_outside: string;
  total_span: string;
  first_check_in: string;
  last_check_out: string;
  remarks: string;
}

const EMPTY: DayForm = {
  log_date: todayIso(),
  status_code: "ATTENDANCE",
  floor_2: "",
  floor_1: "",
  combined_floor: "",
  break_outside: "",
  total_span: "",
  first_check_in: "",
  last_check_out: "",
  remarks: "",
};

export function AttendancePage() {
  const today = todayIso();
  const [statuses, setStatuses] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState(today.slice(0, 7) + "-01");
  const [to, setTo] = useState(today.slice(0, 7) + "-28");
  const [statusFilter, setStatusFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<DayForm | null>(null);
  const [editing, setEditing] = useState(false);
  const [detail, setDetail] = useState<any | null>(null);
  const [punch, setPunch] = useState({ zone_name: "", segment_type: "FLOOR_2", punch_in_time: "", punch_out_time: "", is_missing_punch: false });
  const [punchMsg, setPunchMsg] = useState("");

  const pageSize = 50;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (statusFilter) params.set("status_code", statusFilter);
      params.set("page", String(page));
      params.set("page_size", String(pageSize));
      const res = await api.get(`/attendance?${params}`);
      setItems(res.items);
      setTotal(res.total);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [from, to, statusFilter, page]);

  useEffect(() => {
    api.get("/attendance/statuses").then(setStatuses).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const statusByCode = Object.fromEntries(statuses.map((s) => [s.status_code, s]));
  const labelFor = (code: string) => statusByCode[code]?.display_label || code.replaceAll("_", " ");

  function openCreate() {
    setEditing(false);
    setForm({ ...EMPTY, log_date: today, status_code: "ATTENDANCE" });
  }

  function openEdit(item: any) {
    setEditing(true);
    setForm({
      log_date: item.log_date,
      status_code: item.status.status_code,
      floor_2: secondsToHms(item.floor_2_seconds),
      floor_1: secondsToHms(item.floor_1_seconds),
      combined_floor: secondsToHms(item.combined_floor_seconds),
      break_outside: secondsToHms(item.break_outside_seconds),
      total_span: secondsToHms(item.total_span_seconds),
      first_check_in: item.first_check_in || "",
      last_check_out: item.last_check_out || "",
      remarks: item.remarks || "",
    });
  }

  function buildBody(f: DayForm) {
    return {
      log_date: f.log_date,
      status_code: f.status_code,
      floor_2_seconds: hmsToSeconds(f.floor_2),
      floor_1_seconds: hmsToSeconds(f.floor_1),
      combined_floor_seconds: hmsToSeconds(f.combined_floor),
      break_outside_seconds: hmsToSeconds(f.break_outside),
      total_span_seconds: hmsToSeconds(f.total_span),
      first_check_in: f.first_check_in || null,
      last_check_out: f.last_check_out || null,
      remarks: f.remarks || null,
    };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError("");
    try {
      const body = buildBody(form);
      if (editing) await api.patch(`/attendance/${form.log_date}`, body);
      else await api.post("/attendance", body);
      setForm(null);
      await load();
    } catch (err: any) {
      setError(err.message + (err.details ? ` — ${JSON.stringify(err.details)}` : ""));
    }
  }

  async function remove(logDate: string) {
    if (!window.confirm(`Delete attendance for ${logDate}? This cannot be undone.`)) return;
    try {
      await api.delete(`/attendance/${logDate}?confirm=true`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function openDetail(logDate: string) {
    try {
      setPunchMsg("");
      setDetail(await api.get(`/attendance/${logDate}`));
    } catch (e: any) {
      setError(e.message);
    }
  }

  async function addPunch(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setPunchMsg("");
    try {
      await api.post(`/attendance/${detail.log_date}/punches`, {
        zone_name: punch.zone_name || null,
        segment_type: punch.segment_type,
        punch_in_time: punch.punch_in_time || null,
        punch_out_time: punch.punch_out_time || null,
        is_missing_punch: punch.is_missing_punch,
      });
      setPunch({ zone_name: "", segment_type: "FLOOR_2", punch_in_time: "", punch_out_time: "", is_missing_punch: false });
      setDetail(await api.get(`/attendance/${detail.log_date}`));
    } catch (e: any) {
      setPunchMsg(e.message);
    }
  }

  async function removePunch(id: number) {
    try {
      await api.delete(`/attendance/punches/${id}`);
      setDetail(await api.get(`/attendance/${detail.log_date}`));
    } catch (e: any) {
      setPunchMsg(e.message);
    }
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div>
      <PageHeader
        title="Attendance"
        subtitle="Daily status and aggregate durations in integer seconds — NULL is shown as “—”"
        actions={<button className="btn-primary" onClick={openCreate}><Plus size={16} /> Add day</button>}
      />
      <ErrorBox message={error && !form ? error : ""} />
      <Card>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div><label className="label">From</label><input type="date" className="input !w-auto" value={from} onChange={(e) => { setPage(1); setFrom(e.target.value); }} /></div>
          <div><label className="label">To</label><input type="date" className="input !w-auto" value={to} onChange={(e) => { setPage(1); setTo(e.target.value); }} /></div>
          <div>
            <label className="label">Status</label>
            <select className="input !w-auto" value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}>
              <option value="">All statuses</option>
              {statuses.map((s) => <option key={s.status_code} value={s.status_code}>{s.display_label}</option>)}
            </select>
          </div>
          <button className="btn-ghost" onClick={() => load()}><RotateCcw size={15} /> Refresh</button>
          <span className="ml-auto pb-2 text-xs text-slate-500">{total} record(s)</span>
        </div>

        {loading ? (
          <Spinner />
        ) : items.length === 0 ? (
          <Empty>No attendance rows in this range.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="th">Date</th><th className="th">Day</th><th className="th">Status</th>
                  <th className="th text-right">Floor 2</th><th className="th text-right">Floor 1</th>
                  <th className="th text-right">Combined floor</th><th className="th text-right">Break</th>
                  <th className="th text-right">Total span</th><th className="th">Flags</th><th className="th"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.attendance_id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40">
                    <td className="td tabular-nums font-medium">{it.log_date}</td>
                    <td className="td text-slate-500">{it.day_of_week}</td>
                    <td className="td">
                      <Badge bg={it.status.badge_bg_hex} color={it.status.badge_text_hex}>{it.status.display_label}</Badge>
                    </td>
                    <td className="td text-right tabular-nums">{fmtDuration(it.floor_2_seconds)}</td>
                    <td className="td text-right tabular-nums">{fmtDuration(it.floor_1_seconds)}</td>
                    <td className="td text-right tabular-nums">{fmtDuration(it.combined_floor_seconds)}</td>
                    <td className="td text-right tabular-nums">{fmtDuration(it.break_outside_seconds)}</td>
                    <td className="td text-right tabular-nums">{fmtDuration(it.total_span_seconds)}</td>
                    <td className="td">
                      <div className="flex flex-wrap gap-1">
                        {it.source_kind === "HISTORICAL" && <Badge bg="#e2e8f0" color="#334155">historical</Badge>}
                        {it.flags.map((f: string) => <Badge key={f} bg="#fee2e2" color="#991b1b">{f}</Badge>)}
                      </div>
                    </td>
                    <td className="td">
                      <div className="flex justify-end gap-1">
                        <button className="rounded p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700" title="Punches" onClick={() => openDetail(it.log_date)}><Clock size={15} /></button>
                        <button className="rounded p-1.5 text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700" title="Edit" onClick={() => openEdit(it)}><Pencil size={15} /></button>
                        <button className="rounded p-1.5 text-rose-500 hover:bg-rose-100 dark:hover:bg-rose-900/40" title="Delete" onClick={() => remove(it.log_date)}><Trash2 size={15} /></button>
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
        <Modal title={editing ? `Edit ${form.log_date}` : "Add attendance day"} onClose={() => setForm(null)} wide>
          <ErrorBox message={error} />
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">Date</label>
                <input type="date" className="input" value={form.log_date} disabled={editing} onChange={(e) => setForm({ ...form, log_date: e.target.value })} required />
              </div>
              <div>
                <label className="label">Status</label>
                <select className="input" value={form.status_code} onChange={(e) => setForm({ ...form, status_code: e.target.value })}>
                  {statuses.map((s) => <option key={s.status_code} value={s.status_code}>{s.display_label}</option>)}
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {([
                ["floor_2", "Floor 2 time (HH:MM:SS)"],
                ["floor_1", "Floor 1 time (HH:MM:SS)"],
                ["combined_floor", "Combined floor (HH:MM:SS)"],
                ["break_outside", "Break outside (HH:MM:SS)"],
                ["total_span", "Total span (HH:MM:SS)"],
              ] as const).map(([key, label]) => (
                <div key={key}>
                  <label className="label">{label}</label>
                  <input className="input font-mono" placeholder="—" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
                </div>
              ))}
            </div>
            <p className="text-xs text-slate-500">Leave a field blank for NULL (—). Values are stored exactly as entered; mismatches are flagged, never rewritten.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label">First check-in (optional)</label>
                <input className="input font-mono" placeholder="HH:MM:SS" value={form.first_check_in} onChange={(e) => setForm({ ...form, first_check_in: e.target.value })} />
              </div>
              <div>
                <label className="label">Last check-out (optional)</label>
                <input className="input font-mono" placeholder="HH:MM:SS" value={form.last_check_out} onChange={(e) => setForm({ ...form, last_check_out: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="label">Remarks</label>
              <textarea className="input" rows={2} value={form.remarks} onChange={(e) => setForm({ ...form, remarks: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setForm(null)}>Cancel</button>
              <button type="submit" className="btn-primary">{editing ? "Save changes" : "Create day"}</button>
            </div>
          </form>
        </Modal>
      )}

      {detail && (
        <Modal title={`Punches — ${detail.log_date}`} onClose={() => setDetail(null)} wide>
          <div className="mb-4 text-sm text-slate-500">
            {detail.status.display_label} · {detail.combined_floor_display} combined floor · source {detail.source_kind}
          </div>
          {detail.punches?.length ? (
            <table className="mb-4 w-full">
              <thead><tr className="border-b border-slate-200 dark:border-slate-800"><th className="th">Zone</th><th className="th">Segment</th><th className="th">In</th><th className="th">Out</th><th className="th">Missing</th><th className="th"></th></tr></thead>
              <tbody>
                {detail.punches.map((p: any) => (
                  <tr key={p.punch_id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className="td">{p.zone_name || "—"}</td>
                    <td className="td">{p.segment_type}</td>
                    <td className="td font-mono">{p.punch_in_time || "—"}</td>
                    <td className="td font-mono">{p.punch_out_time || "—"}</td>
                    <td className="td">{p.is_missing_punch ? "yes" : "no"}</td>
                    <td className="td text-right"><button className="text-rose-500" onClick={() => removePunch(p.punch_id)} aria-label="Delete punch"><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No punch segments recorded for this day.</Empty>
          )}
          <ErrorBox message={punchMsg} />
          <form onSubmit={addPunch} className="grid gap-3 sm:grid-cols-5">
            <div><label className="label">Zone</label><input className="input" value={punch.zone_name} onChange={(e) => setPunch({ ...punch, zone_name: e.target.value })} placeholder="Floor 2" /></div>
            <div>
              <label className="label">Segment</label>
              <select className="input" value={punch.segment_type} onChange={(e) => setPunch({ ...punch, segment_type: e.target.value })}>
                {["FLOOR_2", "FLOOR_1", "BREAK_OUTSIDE", "OTHER"].map((s) => <option key={s}>{s}</option>)}
              </select>
            </div>
            <div><label className="label">In</label><input className="input font-mono" placeholder="HH:MM:SS" value={punch.punch_in_time} onChange={(e) => setPunch({ ...punch, punch_in_time: e.target.value })} /></div>
            <div><label className="label">Out</label><input className="input font-mono" placeholder="HH:MM:SS" value={punch.punch_out_time} onChange={(e) => setPunch({ ...punch, punch_out_time: e.target.value })} /></div>
            <div className="flex items-end gap-2">
              <label className="flex items-center gap-1.5 pb-2 text-xs"><input type="checkbox" checked={punch.is_missing_punch} onChange={(e) => setPunch({ ...punch, is_missing_punch: e.target.checked })} /> missing</label>
              <button className="btn-primary !px-3" type="submit">Add</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
