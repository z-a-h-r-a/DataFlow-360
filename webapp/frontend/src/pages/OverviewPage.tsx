import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  CircleDollarSign,
  Clock3,
  Database,
  GitBranch,
  PlayCircle,
  ShieldCheck,
  ShoppingCart,
  Workflow,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../services/api";
import { useApi } from "../hooks/useApi";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ErrorState,
  PageHeader,
  ProgressBar,
  Spinner,
  StatCard,
  StatusPill,
} from "../components/ui";
import {
  formatDateTime,
  formatMoney,
  formatNumber,
  formatPct,
  formatSeconds,
} from "../lib/format";

const tooltipStyle = {
  backgroundColor: "#fff",
  border: "1px solid #e2e8f0",
  borderRadius: 12,
  fontSize: 12,
  boxShadow: "0 6px 20px rgba(15,23,42,0.08)",
};

const quickLinks = [
  {
    to: "/pipeline",
    label: "Pipeline",
    description: "Run and observe dbt jobs",
    icon: Workflow,
  },
  {
    to: "/analytics",
    label: "Analytics",
    description: "Revenue, RFM, delivery",
    icon: BarChart3,
  },
  {
    to: "/lineage",
    label: "Lineage",
    description: "Model graph & star schema",
    icon: GitBranch,
  },
  {
    to: "/demo",
    label: "Demo Center",
    description: "Break it, then fix it",
    icon: PlayCircle,
  },
];

export default function OverviewPage() {
  const { data, error, loading, reload } = useApi(api.summary, "summary");
  const revenue = useApi(api.revenue, "overview-revenue");

  if (loading && !data) return <Spinner label="Loading project overview…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const { project, documented, manifest, live, last_run: run } = data;
  const kpis = live.kpis;
  const checksPassed = run.available ? run.checks_passed : documented.expected_checks;
  const tableCount = live.table_counts ? Object.keys(live.table_counts).length : 0;

  const revenueSeries = (revenue.data ?? []).map((row) => ({
    label: `${row.month_name.slice(0, 3)} ${String(row.year).slice(2)}`,
    revenue: row.revenue,
    orders: row.orders,
  }));

  return (
    <div>
      <PageHeader
        eyebrow={`Day 01 · ${project.date}`}
        title="DataFlow 360"
        subtitle={project.subtitle}
        actions={
          <>
            <Link to="/analytics">
              <Button variant="secondary" icon={<BarChart3 className="h-4 w-4" />}>
                Analytics
              </Button>
            </Link>
            <Link to="/demo">
              <Button icon={<PlayCircle className="h-4 w-4" />}>Open demo</Button>
            </Link>
          </>
        }
      />

      <Card className="mb-6 overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-5 py-4">
          {project.architecture.map((step, index) => (
            <div key={step} className="flex items-center gap-2">
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
                {step}
              </span>
              {index < project.architecture.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 text-slate-300" />
              )}
            </div>
          ))}
        </div>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Delivered orders"
          value={kpis ? formatNumber(kpis.delivered_orders) : "—"}
          hint={kpis ? `${formatNumber(kpis.total_orders)} orders total` : "Warehouse not built"}
          icon={<ShoppingCart className="h-4 w-4" />}
          tone="info"
          tag={live.available ? "Live · DuckDB" : "Warehouse missing"}
        />
        <StatCard
          label="Delivered revenue"
          value={kpis ? formatMoney(kpis.revenue) : "—"}
          hint={kpis ? `AOV ${formatMoney(kpis.avg_order_value)}` : "Run the pipeline to populate"}
          icon={<CircleDollarSign className="h-4 w-4" />}
          tone="success"
          tag={live.available ? "Live · DuckDB" : "Warehouse missing"}
        />
        <StatCard
          label="On-time delivery"
          value={kpis ? formatPct(kpis.on_time_rate) : "—"}
          hint={kpis ? `Avg ${Number(kpis.avg_delivery_days).toFixed(2)} days` : "Delivered orders only"}
          icon={<Clock3 className="h-4 w-4" />}
          tone="warning"
          tag={live.available ? "Live · DuckDB" : "Warehouse missing"}
        />
        <StatCard
          label="Quality checks"
          value={`${formatNumber(checksPassed)} / ${formatNumber(documented.expected_checks)}`}
          hint={`${documented.data_tests} data tests · ${documented.singular_tests} singular`}
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="info"
          tag="Verified dbt build"
        />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Monthly delivered revenue"
            subtitle="Computed live from the star schema"
            actions={<Badge tone="info">fct_orders</Badge>}
          />
          <div className="px-3 py-4">
            {revenue.loading && !revenue.data ? (
              <Spinner label="Loading revenue…" />
            ) : revenueSeries.length === 0 ? (
              <p className="px-2 py-10 text-center text-sm text-slate-400">
                No revenue rows available. Build the warehouse first.
              </p>
            ) : (
              <ResponsiveContainer width="100%" height={248}>
                <AreaChart data={revenueSeries} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4f7dfb" stopOpacity={0.32} />
                      <stop offset="100%" stopColor="#4f7dfb" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#94a3b8" }} tickLine={false} axisLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    tickLine={false}
                    axisLine={false}
                    width={64}
                    tickFormatter={(value) => formatNumber(Number(value))}
                  />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    formatter={(value) => [formatMoney(Number(value)), "Revenue"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#3661e8"
                    strokeWidth={2}
                    fill="url(#revenueFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Data quality snapshot" subtitle="Latest local dbt build" />
          <div className="space-y-4 px-5 py-4">
            <div className="flex items-center justify-between">
              <StatusPill status={run.available ? run.overall : "empty"} />
              <span className="text-xs text-slate-500">{Number(run.success_pct).toFixed(1)}% pass rate</span>
            </div>
            <ProgressBar value={run.success_pct} tone={run.failed > 0 ? "danger" : "success"} />
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-emerald-50 py-2">
                <p className="text-lg font-bold text-emerald-700">{run.tests_passed}</p>
                <p className="text-[10px] uppercase tracking-wide text-emerald-600">passed</p>
              </div>
              <div className="rounded-lg bg-rose-50 py-2">
                <p className="text-lg font-bold text-rose-700">{run.failed}</p>
                <p className="text-[10px] uppercase tracking-wide text-rose-600">failed</p>
              </div>
              <div className="rounded-lg bg-amber-50 py-2">
                <p className="text-lg font-bold text-amber-700">{run.warned}</p>
                <p className="text-[10px] uppercase tracking-wide text-amber-600">warned</p>
              </div>
            </div>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-slate-500">Total checks</dt>
                <dd className="font-medium text-slate-800">{formatNumber(run.total_checks)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Build duration</dt>
                <dd className="font-medium text-slate-800">{formatSeconds(run.elapsed_seconds)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Last run</dt>
                <dd className="font-medium text-slate-800">{formatDateTime(run.generated_at)}</dd>
              </div>
            </dl>
            <Link to="/quality">
              <Button variant="secondary" size="sm" className="w-full" icon={<ShieldCheck className="h-3.5 w-3.5" />}>
                Inspect test results
              </Button>
            </Link>
          </div>
        </Card>
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title="Warehouse inventory" subtitle="Manifest + live DuckDB" />
          <div className="grid grid-cols-2 gap-3 px-5 py-4">
            {[
              { label: "Models", value: manifest.models ?? documented.models, icon: Boxes },
              { label: "Seeds", value: manifest.seeds ?? documented.seeds, icon: Database },
              { label: "Data tests", value: documented.data_tests, icon: CheckCircle2 },
              { label: "Tables", value: tableCount, icon: Database },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3">
                  <Icon className="h-4 w-4 text-slate-400" />
                  <p className="mt-1.5 text-xl font-bold text-slate-900">{formatNumber(item.value)}</p>
                  <p className="text-[11px] text-slate-500">{item.label}</p>
                </div>
              );
            })}
          </div>
          <div className="border-t border-slate-100 px-5 py-3 text-[11px] text-slate-400">
            Synthetic dataset generated with seed {documented.source_seed}
          </div>
        </Card>

        <Card>
          <CardHeader title="Quick access" subtitle="Jump straight to a workflow" />
          <div className="grid grid-cols-2 gap-2 p-3">
            {quickLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className="group rounded-xl border border-slate-100 bg-slate-50/50 p-3 transition-colors hover:border-brand-200 hover:bg-brand-50/40"
                >
                  <Icon className="h-4 w-4 text-slate-400 group-hover:text-brand-600" />
                  <p className="mt-1.5 text-xs font-semibold text-slate-800">{link.label}</p>
                  <p className="text-[10px] text-slate-500">{link.description}</p>
                </Link>
              );
            })}
          </div>
        </Card>

        <Card>
          <CardHeader title="Latest execution" subtitle="From target/run_results.json" />
          <div className="space-y-2.5 px-5 py-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Status</span>
              <StatusPill status={run.available ? run.overall : "empty"} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Command</span>
              <span className="font-mono text-[11px] text-slate-700">{run.last_command ?? "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Generated</span>
              <span className="text-slate-700">{formatDateTime(run.generated_at)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Invocation</span>
              <span className="truncate font-mono text-[10px] text-slate-500">
                {(run.invocation_id ?? "—").slice(0, 12)}
              </span>
            </div>
            {!run.available && run.message && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-700">{run.message}</p>
            )}
          </div>
          <div className="border-t border-slate-100 px-5 py-3">
            <Link to="/pipeline">
              <Button variant="ghost" size="sm" className="w-full" icon={<Workflow className="h-3.5 w-3.5" />}>
                Manage pipeline
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
