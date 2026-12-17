import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { api, setCsrf, setOnUnauthorized } from "./api";
import { AuthPage } from "./pages/AuthPage";
import { Layout } from "./components/Layout";

// Landing (and its landing-only deps: Lenis, Motion) stay out of the app shell chunk.
const LandingPage = lazy(() =>
  import("./pages/LandingPage").then((m) => ({ default: m.LandingPage })),
);
import { DashboardPage } from "./pages/DashboardPage";
import { AttendancePage } from "./pages/AttendancePage";
import { CalendarPage } from "./pages/CalendarPage";
import { ExpensesPage } from "./pages/ExpensesPage";
import { BudgetsPage } from "./pages/BudgetsPage";
import { AnalyticsPage } from "./pages/AnalyticsPage";
import { ImportPage } from "./pages/ImportPage";
import { InspectorPage } from "./pages/InspectorPage";
import { MaintenancePage } from "./pages/MaintenancePage";
import { SettingsPage } from "./pages/SettingsPage";

export interface AuthUser {
  user_id: number;
  username: string;
  display_name: string;
  target_daily_seconds: number;
  calculation_basis: string;
  default_currency: string;
  theme: string;
}

interface AuthState {
  user: AuthUser | null;
  setUser: (u: AuthUser | null) => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>({ user: null, setUser: () => {}, refresh: async () => {} });

export function useAuth() {
  return useContext(AuthContext);
}

export function applyTheme(theme: string) {
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
  const dark = theme === "dark" || (theme === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
  localStorage.setItem("mw_theme", theme);
}

export function App() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booted, setBooted] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const st = await api.get("/auth/status");
      setSetupRequired(st.setup_required);
      setUser(st.authenticated ? st.user : null);
      if (st.authenticated && st.user?.theme) applyTheme(st.user.theme);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem("mw_theme");
    if (saved) applyTheme(saved);
    setOnUnauthorized(() => {
      setCsrf("");
      setUser(null);
    });
    refresh().finally(() => setBooted(true));
    return () => setOnUnauthorized(null);
  }, [refresh]);

  const onAuthed = (u: AuthUser) => {
    setUser(u);
    if (u.theme) applyTheme(u.theme);
  };

  if (!booted) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">Loading…</div>;

  if (!user) {
    return (
      <BrowserRouter>
        <Routes>
          <Route
            path="/welcome"
            element={
              <Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center text-sm text-slate-500">
                    Loading…
                  </div>
                }
              >
                <LandingPage />
              </Suspense>
            }
          />
          <Route
            path="/login"
            element={<AuthPage setupRequired={setupRequired} onAuthed={onAuthed} />}
          />
          <Route path="*" element={<Navigate to="/welcome" replace />} />
        </Routes>
      </BrowserRouter>
    );
  }

  return (
    <AuthContext.Provider value={{ user, setUser, refresh }}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/attendance" element={<AttendancePage />} />
            <Route path="/calendar" element={<CalendarPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/budgets" element={<BudgetsPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/import" element={<ImportPage />} />
            <Route path="/inspector" element={<InspectorPage />} />
            <Route path="/maintenance" element={<MaintenancePage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthContext.Provider>
  );
}

export default App;
