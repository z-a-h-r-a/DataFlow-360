import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Search,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { api } from "../services/api";
import { useApi } from "../hooks/useApi";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  PageHeader,
  ProgressBar,
  Spinner,
  StatCard,
  StatusPill,
  Tabs,
} from "../components/ui";
import { downloadCsv } from "../lib/download";
import { formatDateTime, formatSeconds } from "../lib/format";

type TabKey = "all" | "data" | "singular" | "failed";

export default function DataQualityPage() {
  const { data, error, loading, reload } = useApi(api.testsResults, "tests");
  const [tab, setTab] = useState<TabKey>("all");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    if (!data) return [];
    const query = search.trim().toLowerCase();
    return data.tests.filter((test) => {
      if (tab === "data" && test.singular) return false;
      if (tab === "singular" && !test.singular) return false;
      if (tab === "failed" && !["fail", "error", "warn"].includes(test.status)) return false;
      if (!query) return true;
      return (
        test.name.toLowerCase().includes(query) ||
        test.model.toLowerCase().includes(query) ||
        test.description.toLowerCase().includes(query)
      );
    });
  }, [data, tab, search]);

  const counts = useMemo(() => {
    const tests = data?.tests ?? [];
    return {
      all: tests.length,
      data: tests.filter((t) => !t.singular).length,
      singular: tests.filter((t) => t.singular).length,
      failed: tests.filter((t) => ["fail", "error", "warn"].includes(t.status)).length,
    };
  }, [data]);

  if (loading && !data) return <Spinner label="Loading test results…" />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return null;

  const { summary, documented } = data;

  return (
    <div>
      <PageHeader
        eyebrow="Reliability"
        title="Data quality"
        subtitle="Every dbt data test and singular assertion, parsed from the latest run_results.json."
        actions={
          <Button
            variant="secondary"
            icon={<Download className="h-4 w-4" />}
            onClick={() =>
              downloadCsv(
                data.tests.map((test) => ({
                  name: test.name,
                  model: test.model,
                  status: test.status,
                  severity: test.severity,
                  execution_time: test.execution_time,
                  failures: test.failures ?? "",
                  singular: test.singular,
                })),
                "day01-data-quality.csv",
              )
            }
            disabled={data.tests.length === 0}
          >
            Export CSV
          </Button>
        }
      />

      <Card className="mb-6 p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold text-slate-900">Quality gate</p>
                <StatusPill status={summary.overall} />
              </div>
              <p className="text-xs text-slate-500">
                {summary.tests_passed}/{summary.tests_total} tests passed · last build{" "}
                {formatDateTime(summary.generated_at)}
              </p>
            </div>
          </div>
          <div className="w-full sm:w-64">
            <div className="mb-1 flex justify-between text-[11px] text-slate-500">
              <span>Pass rate</span>
              <span className="font-semibold text-slate-700">{Number(summary.success_pct).toFixed(1)}%</span>
            </div>
            <ProgressBar value={summary.success_pct} tone={summary.failed > 0 ? "danger" : "success"} />
          </div>
        </div>
      </Card>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total checks"
          value={summary.total_checks}
          hint={`${documented.expected_checks} expected per documented build`}
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="info"
        />
        <StatCard
          label="Passed"
          value={summary.tests_passed}
          hint={`of ${summary.tests_total} tests`}
          icon={<CheckCircle2 className="h-4 w-4" />}
          tone="success"
        />
        <StatCard
          label="Failed / warned"
          value={`${summary.failed} / ${summary.warned}`}
          hint={summary.failed + summary.warned === 0 ? "No issues detected" : "Investigate below"}
          icon={<XCircle className="h-4 w-4" />}
          tone={summary.failed > 0 ? "danger" : "success"}
        />
        <StatCard
          label="Build duration"
          value={formatSeconds(summary.elapsed_seconds)}
          hint={`${documented.data_tests} data + ${documented.singular_tests} singular`}
          icon={<Clock className="h-4 w-4" />}
          tone="warning"
        />
      </div>

      <Card>
        <CardHeader
          title="Test inventory"
          subtitle="Filter by scope, status or search by name and model"
          actions={
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search tests…"
                className="h-8 w-40 rounded-lg border border-slate-300 pl-8 pr-2 text-xs focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 sm:w-56"
              />
            </div>
          }
        />

        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-5 py-3">
          <Tabs<TabKey>
            value={tab}
            onChange={setTab}
            items={[
              { key: "all", label: "All", count: counts.all },
              { key: "data", label: "Data tests", count: counts.data },
              { key: "singular", label: "Singular", count: counts.singular },
              { key: "failed", label: "Issues", count: counts.failed },
            ]}
          />
          <span className="ml-auto text-[11px] text-slate-400">
            {filtered.length} result{filtered.length === 1 ? "" : "s"} shown
          </span>
        </div>

        <div className="p-4">
          {filtered.length === 0 ? (
            <EmptyState
              title="No tests match this filter"
              description="Try a different scope or clear the search field."
              icon={<Search className="h-6 w-6" />}
            />
          ) : (
            <div className="grid gap-3 xl:grid-cols-2">
              {filtered.map((test) => (
                <div
                  key={test.unique_id}
                  className="rounded-xl border border-slate-100 bg-white p-4 transition-shadow hover:shadow-sm"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-medium text-slate-800">{test.name}</p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        on <span className="font-mono">{test.model}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Badge tone={test.singular ? "warning" : "info"}>
                        {test.singular ? "singular" : "generic"}
                      </Badge>
                      <StatusPill status={test.status} />
                    </div>
                  </div>
                  {test.description && test.description !== "—" && (
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{test.description}</p>
                  )}
                  <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" /> {Number(test.execution_time).toFixed(3)}s
                    </span>
                    <span>severity: {test.severity}</span>
                    {test.failures !== null && <span>failures: {test.failures}</span>}
                  </div>
                  {test.message && (
                    <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-700">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                      <span className="line-clamp-3">{test.message}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    </div>
  );
}
