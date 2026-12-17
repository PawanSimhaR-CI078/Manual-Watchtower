import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  CalendarDays,
  Database,
  FileUp,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Moon,
  PieChart,
  Receipt,
  Settings,
  ShieldCheck,
  Sun,
  Wallet,
  Menu,
  X,
} from "lucide-react";
import { api, setCsrf } from "../api";
import { applyTheme, useAuth } from "../App";

const LINKS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/attendance", label: "Attendance", icon: ListChecks },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/expenses", label: "Expenses", icon: Receipt },
  { to: "/budgets", label: "Budgets", icon: Wallet },
  { to: "/analytics", label: "Analytics", icon: PieChart },
  { to: "/import", label: "Import", icon: FileUp },
  { to: "/inspector", label: "Inspector", icon: Database },
  { to: "/maintenance", label: "Maintenance", icon: ShieldCheck },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function Layout() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  async function logout() {
    try {
      await api.post("/auth/logout");
    } catch {
      /* ignore */
    }
    setCsrf("");
    setUser(null);
  }

  async function toggleTheme() {
    const theme = dark ? "light" : "dark";
    applyTheme(theme);
    setDark(!dark);
    if (user) setUser({ ...user, theme });
    try {
      await api.patch("/settings", { theme });
    } catch {
      /* local theme still applies for this session */
    }
  }

  return (
    <div className="flex min-h-screen">
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5 dark:border-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ShieldCheck size={19} />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">Manual Watchtower</div>
            <div className="text-[11px] text-slate-500">Local-first</div>
          </div>
          <button className="ml-auto rounded p-1 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>
        <nav className="space-y-1 p-3">
          {LINKS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                }`
              }
            >
              <Icon size={17} />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80 sm:px-6">
          <button className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-1.5 text-sm text-slate-500">
            <BarChart3 size={15} />
            <span>Personal analytics workspace</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button className="btn-ghost !px-2.5 !py-1.5" onClick={toggleTheme} aria-label="Toggle theme" title="Toggle theme">
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button className="btn-ghost !py-1.5 text-xs" onClick={() => navigate("/settings")} title="Settings">
              {user?.display_name || user?.username}
            </button>
            <button className="btn-ghost !px-2.5 !py-1.5" onClick={logout} aria-label="Sign out" title="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
