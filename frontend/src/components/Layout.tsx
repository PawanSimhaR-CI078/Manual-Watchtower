import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  CalendarDays,
  Database,
  FileUp,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  PieChart,
  Receipt,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Wallet,
  X,
} from "lucide-react";
import { api, setCsrf } from "../api";
import { applyTheme, useAuth } from "../App";

const NAV_GROUPS = [
  {
    label: "Overview",
    links: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      { to: "/calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    label: "Tracking",
    links: [
      { to: "/attendance", label: "Attendance", icon: ListChecks },
      { to: "/expenses", label: "Expenses", icon: Receipt },
      { to: "/budgets", label: "Budgets", icon: Wallet },
      { to: "/analytics", label: "Analytics", icon: PieChart },
    ],
  },
  {
    label: "Data",
    links: [
      { to: "/import", label: "Import", icon: FileUp },
      { to: "/inspector", label: "Inspector", icon: Database },
      { to: "/maintenance", label: "Maintenance", icon: ShieldCheck },
    ],
  },
  {
    label: "System",
    links: [{ to: "/settings", label: "Settings", icon: Settings }],
  },
];

const ALL_LINKS = NAV_GROUPS.flatMap((g) => g.links);

function CommandPalette({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState("");
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const query = q.trim().toLowerCase();
  const items = ALL_LINKS.filter((l) => l.label.toLowerCase().includes(query));

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function go(to: string) {
    navigate(to);
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="view-enter w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 px-4 dark:border-slate-800">
          <Search size={16} className="shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            className="w-full bg-transparent py-3.5 text-sm outline-none"
            placeholder="Jump to a page…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && items[0]) go(items[0].to);
            }}
            aria-label="Search pages"
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-400 dark:border-slate-700">
            esc
          </kbd>
        </div>
        <ul className="max-h-72 overflow-y-auto p-2">
          {items.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-slate-400">No matches</li>
          )}
          {items.map((l) => (
            <li key={l.to}>
              <button
                onClick={() => go(l.to)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-indigo-50 hover:text-indigo-700 dark:hover:bg-indigo-950/40 dark:hover:text-indigo-300"
              >
                <l.icon size={16} className="text-slate-400" />
                {l.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function Layout() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const current = ALL_LINKS.find((l) => l.to === location.pathname);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white transition-transform dark:border-slate-800 dark:bg-slate-900 lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-5 dark:border-slate-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <ShieldCheck size={19} />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">Manual Watchtower</div>
            <div className="text-[11px] text-slate-500">Local-first</div>
          </div>
          <button
            className="ml-auto rounded p-1 lg:hidden"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto p-3">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="mb-4 last:mb-0">
              <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.links.map(({ to, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === "/"}
                    onClick={() => setOpen(false)}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all duration-150 ${
                        isActive
                          ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon
                          size={17}
                          className={`transition-transform duration-150 group-hover:scale-110 ${isActive ? "" : "text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200"}`}
                        />
                        {label}
                        {isActive && (
                          <span className="ml-auto h-1.5 w-1.5 rounded-full bg-indigo-500" />
                        )}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-slate-200 p-4 text-[11px] leading-relaxed text-slate-500 dark:border-slate-800">
          Everything stays on this machine.
          <br />
          SQLite · 127.0.0.1
        </div>
      </aside>

      {open && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center gap-3 border-b border-slate-200 bg-white/80 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/80 sm:px-6">
          <button
            className="rounded-lg p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
          >
            <Menu size={20} />
          </button>
          <div className="flex min-w-0 items-center gap-1.5 text-sm text-slate-500">
            <BarChart3 size={15} className="shrink-0" />
            <span className="truncate">{current ? current.label : "Personal analytics workspace"}</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden items-center gap-2 rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-500 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-700 dark:hover:text-indigo-300 sm:flex"
              aria-label="Open command palette"
            >
              <Search size={14} />
              Jump to…
              <kbd className="rounded border border-slate-200 px-1 py-0.5 text-[10px] dark:border-slate-700">
                Ctrl K
              </kbd>
            </button>
            <button
              className="rounded-full border border-slate-200 p-2 text-slate-500 transition-colors hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:text-slate-400 dark:hover:border-indigo-700 dark:hover:text-indigo-300 sm:hidden"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open command palette"
            >
              <Search size={15} />
            </button>
            <button
              className="btn-ghost !rounded-full !px-2.5 !py-1.5"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title="Toggle theme"
            >
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <button
              className="btn-ghost !rounded-full !py-1.5 text-xs"
              onClick={() => navigate("/settings")}
              title="Settings"
            >
              {user?.display_name || user?.username}
            </button>
            <button
              className="btn-ghost !rounded-full !px-2.5 !py-1.5"
              onClick={logout}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 sm:p-6">
          <div key={location.pathname} className="view-enter">
            <Outlet />
          </div>
        </main>
      </div>

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}
