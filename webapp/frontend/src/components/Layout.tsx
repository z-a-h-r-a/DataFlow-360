import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  Database,
  GitBranch,
  LayoutDashboard,
  Menu,
  Minimize2,
  MonitorPlay,
  PlayCircle,
  ShieldCheck,
  Workflow,
  X,
} from "lucide-react";
import { cn } from "../lib/cn";
import { usePresentation } from "../context/PresentationContext";
import { useJobs } from "../context/JobsContext";
import { useApi } from "../hooks/useApi";
import { api } from "../services/api";
import { Badge } from "./ui";

const navigation = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/pipeline", label: "Pipeline", icon: Workflow },
  { to: "/quality", label: "Data Quality", icon: ShieldCheck },
  { to: "/analytics", label: "Business Analytics", icon: BarChart3 },
  { to: "/lineage", label: "Data Lineage", icon: GitBranch },
  { to: "/database", label: "Database Explorer", icon: Database },
  { to: "/demo", label: "Demo Center", icon: PlayCircle },
  { to: "/docs", label: "Documentation", icon: BookOpen },
];

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full w-64 flex-col bg-navy-900 text-slate-300">
      <div className="flex items-center gap-3 px-5 py-5">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-sm font-extrabold text-white shadow-lg shadow-brand-900/40">
          DF
        </div>
        <div className="leading-tight">
          <p className="text-sm font-semibold text-white">DataFlow 360</p>
          <p className="text-[11px] text-slate-400">ELT Control Center</p>
        </div>
      </div>

      <nav className="mt-1 flex-1 space-y-1 px-3">
        {navigation.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-400 hover:bg-navy-800 hover:text-white",
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

function HealthIndicator() {
  const { data, error } = useApi(api.health, "health", 15000);
  if (error) {
    return (
      <Badge tone="danger" dot>
        API offline
      </Badge>
    );
  }
  if (!data) {
    return (
      <Badge tone="neutral" dot>
        Connecting…
      </Badge>
    );
  }
  const dbOk = data.checks.database;
  return (
    <Badge tone={dbOk ? "success" : "warning"} dot>
      {dbOk ? "Warehouse connected" : "DB not built"}
    </Badge>
  );
}

export default function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { presentation, toggle } = usePresentation();
  const { job, isRunning } = useJobs();

  if (presentation) {
    return (
      <div className="min-h-screen bg-slate-50">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </div>
        <button
          onClick={toggle}
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-full bg-navy-900 px-4 py-2.5 text-sm font-medium text-white shadow-lift hover:bg-navy-800"
        >
          <Minimize2 className="h-4 w-4" />
          Exit presentation
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-40 hidden lg:block">
        <Sidebar />
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative h-full w-64">
            <Sidebar onNavigate={() => setMobileOpen(false)} />
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-2 top-2 rounded-md p-1.5 text-slate-400 hover:bg-navy-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white/85 px-4 backdrop-blur sm:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden text-xs font-semibold uppercase tracking-wider text-slate-400 sm:block">
              DataFlow 360 · dbt × DuckDB
            </span>
            <HealthIndicator />
            {isRunning && job && (
              <Badge tone="info" dot>
                {job.name}…
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={toggle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <MonitorPlay className="h-3.5 w-3.5" />
              Presentation
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>

        <footer className="border-t border-slate-200 px-6 py-3 text-center text-[11px] text-slate-400">
          DataFlow 360 · Day 01 — Modern ELT with dbt &amp; DuckDB · synthetic data (seed 42)
        </footer>
      </div>
    </div>
  );
}
