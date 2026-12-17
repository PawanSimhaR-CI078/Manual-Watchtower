import { Component, lazy, Suspense, useEffect, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Lenis from "lenis";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  CalendarDays,
  ListChecks,
  PieChart,
  Receipt,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import "lenis/dist/lenis.css";
import { MONTHS, WEEKDAYS } from "../lib/format";
import deskImg from "../assets/landing/desk.jpg";
import workspaceImg from "../assets/landing/workspace.jpg";
import laptopImg from "../assets/landing/laptop.jpg";

const FEATURES = [
  {
    icon: CalendarDays,
    title: "Unified calendar",
    desc: "Year, month and day views with attendance, spend and your own events on one timeline.",
  },
  {
    icon: ListChecks,
    title: "Attendance intelligence",
    desc: "Floor hours, span, breaks and flags per day - exactly as recorded, never rewritten.",
  },
  { icon: Receipt, title: "Expenses", desc: "Categories, payment methods and notes, all in integer paise." },
  {
    icon: Wallet,
    title: "Budgets",
    desc: "Monthly limits per category with live spent, remaining and over-budget states.",
  },
  {
    icon: PieChart,
    title: "Analytics",
    desc: "Where the money and the hours actually go, split office vs non-office days.",
  },
  {
    icon: ShieldCheck,
    title: "Local-first, private",
    desc: "FastAPI + SQLite on your machine. No cloud, no telemetry, no account anywhere else.",
  },
];

const ease: [number, number, number, number] = [0.22, 1, 0.36, 1];

const Hero3D = lazy(() =>
  import("../components/Hero3D").then((m) => ({ default: m.Hero3D })),
);

/** Keeps the landing usable if the 3D chunk fails to load or WebGL is absent. */
class QuietBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, delay, ease }}
    >
      {children}
    </motion.div>
  );
}

export function LandingPage() {
  const reduce = useReducedMotion();

  // Smooth scrolling only on the landing; the app keeps native scroll.
  useEffect(() => {
    if (reduce) return;
    const lenis = new Lenis({ duration: 1.1, smoothWheel: true });
    let raf = 0;
    const loop = (time: number) => {
      lenis.raf(time);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      lenis.destroy();
    };
  }, [reduce]);

  const enter = (delay = 0) =>
    reduce
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay, ease },
        };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-slate-50/80 backdrop-blur dark:border-slate-800/70 dark:bg-slate-950/80">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck size={19} />
          </div>
          <span className="text-sm font-semibold">Manual Watchtower</span>
          <nav className="ml-auto hidden items-center gap-6 text-sm text-slate-600 sm:flex dark:text-slate-300">
            <a
              className="transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
              href="#features"
            >
              Features
            </a>
            <a
              className="transition-colors hover:text-indigo-600 dark:hover:text-indigo-400"
              href="#private"
            >
              Private
            </a>
          </nav>
          <Link to="/login" className="btn-primary ml-auto rounded-full sm:ml-0">
            Open app <ArrowRight size={15} />
          </Link>
        </div>
      </header>

      <section className="relative overflow-hidden">
        {!reduce && (
          <QuietBoundary>
            <Suspense fallback={null}>
              <Hero3D />
            </Suspense>
          </QuietBoundary>
        )}
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 left-1/2 h-[480px] w-[480px] -translate-x-1/2 rounded-full bg-indigo-500/15 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2">
          <div>
            <motion.span
              {...enter()}
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950/50 dark:text-indigo-300"
            >
              <Sparkles size={12} /> Local-first · no cloud
            </motion.span>
            <motion.h1
              {...enter(0.06)}
              className="mt-5 text-5xl font-semibold leading-[1.02] tracking-tight sm:text-6xl"
            >
              Your hours, your money, your calendar. One private command center.
            </motion.h1>
            <motion.p
              {...enter(0.12)}
              className="mt-5 max-w-xl text-base text-slate-600 dark:text-slate-400"
            >
              Manual Watchtower turns attendance, working hours, leave, budgets and daily spend
              into one calm dashboard - running entirely on this machine.
            </motion.p>
            <motion.div {...enter(0.18)} className="mt-8 flex flex-wrap items-center gap-3">
              <Link to="/login" className="btn-primary rounded-full px-5">
                Open the app <ArrowRight size={16} />
              </Link>
              <a href="#features" className="btn-ghost rounded-full px-5">
                See what's inside
              </a>
            </motion.div>
          </div>
          <motion.div {...enter(0.2)}>
            <HeroPreview />
          </motion.div>
        </div>
      </section>

      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <Reveal>
          <h2 className="text-2xl font-semibold tracking-tight">Everything in one place</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-500 dark:text-slate-400">
            Built around the questions you actually ask: how long did I work, where did the money
            go, what is coming up.
          </p>
        </Reveal>
        <div className="mt-10 border-t border-slate-200 dark:border-slate-800">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 0.04}>
              <div className="group grid gap-1.5 border-b border-slate-200 py-6 transition-colors hover:bg-white sm:grid-cols-[3rem_1fr_1.6fr] sm:items-baseline sm:gap-4 dark:border-slate-800 dark:hover:bg-slate-900/60">
                <span className="text-xs font-semibold tabular-nums text-slate-400 dark:text-slate-500">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <h3 className="flex items-center gap-2 text-lg font-semibold tracking-tight transition-colors group-hover:text-indigo-600 dark:group-hover:text-indigo-400">
                  <f.icon size={16} className="text-slate-400" />
                  {f.title}
                </h3>
                <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                  {f.desc}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6">
        <Reveal>
          <h2 className="text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
            Built for one person.
            <br />
            <span className="text-slate-400 dark:text-slate-600">Yours</span> only.
          </h2>
          <p className="mt-4 max-w-md text-sm text-slate-500 dark:text-slate-400">
            No accounts to share, no team settings, no dashboards for someone else. Just your
            hours, your spend and your plans.
          </p>
        </Reveal>
      </section>

      <div className="mx-auto grid max-w-6xl gap-3 px-4 pb-16 sm:grid-cols-3 sm:px-6">
        {[deskImg, workspaceImg, laptopImg].map((src, i) => (
          <img
            key={i}
            src={src}
            alt=""
            width={1200}
            height={800}
            loading="lazy"
            decoding="async"
            className="h-40 w-full rounded-2xl object-cover shadow-sm transition-transform duration-300 hover:scale-[1.02] sm:h-48"
          />
        ))}
      </div>

      <section id="private" className="mx-auto max-w-6xl scroll-mt-20 px-4 pb-16 sm:px-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-3xl bg-slate-900 px-6 py-12 text-slate-100 sm:px-12 dark:bg-indigo-950">
          <div
            aria-hidden
            className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-indigo-500/20 blur-3xl"
          />
          <ShieldCheck className="mb-4 text-indigo-300" size={28} />
          <h2 className="max-w-xl text-2xl font-semibold tracking-tight">
            Your data never leaves this machine.
          </h2>
          <p className="mt-3 max-w-xl text-sm text-slate-300">
            SQLite on disk, served by a local FastAPI process at 127.0.0.1. No accounts, no
            analytics, no external APIs. Back it up or restore it from the Maintenance page
            whenever you want.
          </p>
          </div>
        </Reveal>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        <Reveal>
          <div className="flex flex-col items-center gap-4 rounded-3xl border border-slate-200 bg-white px-6 py-12 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-2xl font-semibold tracking-tight">Ready when you are.</h2>
            <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">
              Sign in and the dashboard picks up where yesterday left off.
            </p>
            <Link to="/login" className="btn-primary rounded-full px-5">
              Enter Manual Watchtower <ArrowRight size={16} />
            </Link>
          </div>
        </Reveal>
      </section>

      <footer className="border-t border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
        Manual Watchtower · runs only on your machine · {new Date().getFullYear()}
      </footer>
    </div>
  );
}

function HeroPreview() {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const dayCount = new Date(y, m, 0).getDate();
  const todayNum = now.getDate();
  return (
    <div className="relative mx-auto w-full max-w-sm">
      <div aria-hidden className="absolute -inset-6 rounded-[2rem] bg-indigo-500/10 blur-2xl" />
      <div className="relative rounded-2xl border border-slate-200/80 bg-white/90 p-4 shadow-xl backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm font-semibold">
            {MONTHS[m - 1]} {y}
          </span>
          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
            Local-first
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[10px]">
          {WEEKDAYS.map((w) => (
            <span key={w} className="font-medium text-slate-400">
              {w[0]}
            </span>
          ))}
          {Array.from({ length: offset }).map((_, i) => (
            <span key={`b${i}`} />
          ))}
          {Array.from({ length: dayCount }, (_, i) => i + 1).map((n) => (
            <span
              key={n}
              className={`flex h-6 items-center justify-center rounded-md tabular-nums ${
                n === todayNum
                  ? "bg-indigo-600 font-semibold text-white"
                  : [3, 5, 12, 19].includes(n)
                    ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300"
                    : "text-slate-500 dark:text-slate-400"
              }`}
            >
              {n}
            </span>
          ))}
        </div>
        <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-500">Combined floor today</span>
            <span className="font-semibold tabular-nums">9h 12m</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-500">Month spend</span>
            <span className="font-semibold tabular-nums text-rose-500">₹4,820.00</span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-500">Next event</span>
            <span className="font-semibold">Dentist · 10:30</span>
          </div>
        </div>
      </div>
      <div className="animate-drift absolute -top-4 right-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium shadow-lg dark:border-slate-700 dark:bg-slate-800">
        Target met
      </div>
      <div className="animate-drift-slow absolute -bottom-3 left-0 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-medium shadow-lg dark:border-slate-700 dark:bg-slate-800">
        7 events this month
      </div>
    </div>
  );
}
