import { useState } from "react";
import { api, setCsrf } from "../api";
import { ErrorBox } from "../components/ui";
import { ShieldCheck } from "lucide-react";

export function AuthPage({ setupRequired, onAuthed }: { setupRequired: boolean; onAuthed: (u: any) => void }) {
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (setupRequired) {
      if (password.length < 10) return setError("Password must be at least 10 characters.");
      if (password !== confirm) return setError("Passwords do not match.");
    }
    setBusy(true);
    try {
      const res = setupRequired
        ? await api.post("/auth/setup", { username, display_name: displayName || username, password })
        : await api.post("/auth/login", { username, password });
      setCsrf(res.csrf_token);
      onAuthed(res.user);
    } catch (err: any) {
      setError(err.message || "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-indigo-50 p-4 dark:from-slate-950 dark:via-slate-950 dark:to-indigo-950">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck size={24} />
          </div>
          <div>
            <div className="text-xl font-semibold">Manual Watchtower</div>
            <div className="text-xs text-slate-500">Local-first attendance & expense intelligence</div>
          </div>
        </div>
        <form onSubmit={submit} className="card space-y-4">
          <div>
            <h1 className="text-lg font-semibold">{setupRequired ? "Create the owner account" : "Sign in"}</h1>
            <p className="mt-1 text-sm text-slate-500">
              {setupRequired ? "This runs once. Everything stays on this machine." : "Welcome back."}
            </p>
          </div>
          <ErrorBox message={error} />
          <div>
            <label className="label" htmlFor="username">Username</label>
            <input id="username" className="input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} maxLength={32} />
          </div>
          {setupRequired && (
            <div>
              <label className="label" htmlFor="displayName">Display name</label>
              <input id="displayName" className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={80} placeholder="Owner" />
            </div>
          )}
          <div>
            <label className="label" htmlFor="password">Password</label>
            <input id="password" className="input" type="password" autoComplete={setupRequired ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={setupRequired ? 10 : 1} />
          </div>
          {setupRequired && (
            <div>
              <label className="label" htmlFor="confirm">Confirm password</label>
              <input id="confirm" className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </div>
          )}
          <button className="btn-primary w-full" type="submit" disabled={busy}>
            {busy ? "Please wait…" : setupRequired ? "Create account & continue" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
