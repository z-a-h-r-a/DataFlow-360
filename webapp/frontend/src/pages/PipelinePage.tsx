import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpen,
  Download,
  Hammer,
  Package,
  RefreshCw,
  Rocket,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { api, type JobResponse } from "../services/api";
import { useApi } from "../hooks/useApi";
import { useJobs } from "../context/JobsContext";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ErrorState,
  EmptyState,
  Modal,
  PageHeader,
  Spinner,
  StatusPill,
} from "../components/ui";
import { LogViewer } from "../components/LogViewer";
import { JobSummaryBar } from "../components/JobStatus";
import { formatDateTime, formatSeconds } from "../lib/format";

interface ActionMeta {
  key: string;
  label: string;
  description: string;
  icon: LucideIcon;
  tone: "primary" | "secondary";
}

const actions: ActionMeta[] = [
  { key: "setup", label: "Setup environment", description: "Install pinned Python dependencies", icon: Package, tone: "secondary" },
  { key: "data", label: "Generate raw data", description: "Regenerate reproducible seed CSVs (seed 42)", icon: Download, tone: "secondary" },
  { key: "build", label: "dbt build", description: "Run seeds, models and tests together", icon: Hammer, tone: "primary" },
  { key: "test", label: "dbt test", description: "Execute the full test suite only", icon: ShieldCheck, tone: "secondary" },
  { key: "analytics", label: "Run analyses", description: "Materialize business analyses and exports", icon: BarChart3, tone: "secondary" },
  { key: "docs", label: "Generate docs", description: "Build the dbt documentation catalog", icon: BookOpen, tone: "secondary" },
  { key: "full", label: "Full pipeline", description: "Setup, data, build, analyses and docs", icon: Rocket, tone: "primary" },
];

export default function PipelinePage() {
  const status = useApi(api.pipelineStatus, "pipeline-status", 5000);
  const { job, isRunning, isStarting, error, start, adopt } = useJobs();
  const [pending, setPending] = useState<string | null>(null);
  const [confirmFull, setConfirmFull] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const run = async (action: string) => {
    setPending(action);
    try {
      await start(action);
    } catch {
      /* surfaced via context error */
    } finally {
      setPending(null);
      setConfirmFull(false);
    }
  };

  const openRecent = async (item: JobResponse) => {
    try {
      setLoadError(null);
      const full = await api.getJob(item.id);
      adopt(full);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    }
  };

  const busy = isRunning || isStarting;

  return (
    <div>
      <PageHeader
        eyebrow="Execution"
        title="Pipeline control"
        subtitle="Trigger allowlisted dbt actions and stream their stdout/stderr live. A single exclusive job can run at a time."
        actions={
          <Button
            variant="secondary"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={status.reload}
            loading={status.loading}
          >
            Refresh status
          </Button>
        }
      />

      {status.error && <ErrorState message={status.error} onRetry={status.reload} />}
      {error && (
        <div className="mb-4">
          <ErrorState message={error} />
        </div>
      )}
      {loadError && (
        <div className="mb-4">
          <ErrorState message={loadError} />
        </div>
      )}

      {status.loading && !status.data ? (
        <Spinner label="Reading pipeline status…" />
      ) : status.data ? (
        <>
          <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {status.data.stages.map((stage) => (
              <Card key={stage.key} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{stage.label}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{stage.description}</p>
                  </div>
                  <StatusPill status={stage.status} />
                </div>
                <div className="mt-3 flex items-center gap-3 text-[11px] text-slate-500">
                  <Badge tone="neutral">{stage.model_count} models</Badge>
                  <span>{stage.duration_seconds !== null ? formatSeconds(stage.duration_seconds) : "no duration"}</span>
                </div>
              </Card>
            ))}
          </div>

          <div className="mb-6 grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader
                title="Run an action"
                subtitle={busy ? "A job is currently running…" : "Every action runs inside the project venv"}
              />
              <div className="space-y-2 p-3">
                {actions.map((action) => {
                  const Icon = action.icon;
                  const isFull = action.key === "full";
                  return (
                    <button
                      key={action.key}
                      disabled={busy}
                      onClick={() => (isFull ? setConfirmFull(true) : run(action.key))}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-100 bg-white px-3 py-2.5 text-left transition-colors hover:border-brand-200 hover:bg-brand-50/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-slate-800">{action.label}</span>
                        <span className="block truncate text-[11px] text-slate-500">{action.description}</span>
                      </span>
                      {pending === action.key && isStarting ? (
                        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand-500 border-t-transparent" />
                      ) : (
                        <Activity className="h-3.5 w-3.5 text-slate-300" />
                      )}
                    </button>
                  );
                })}
              </div>
            </Card>

            <div className="lg:col-span-2">
              {job ? (
                <div className="space-y-3">
                  <JobSummaryBar job={job} />
                  <LogViewer logs={job.logs} height="h-[336px]" />
                </div>
              ) : (
                <Card className="p-3">
                  <CardHeader title="Live output" subtitle="Start an action to stream logs" className="border-none px-2 pt-1" />
                  <LogViewer logs={[]} height="h-[332px]" />
                </Card>
              )}
            </div>
          </div>

          <Card>
            <CardHeader
              title="Recent jobs"
              subtitle="In-memory job history (most recent first)"
              actions={
                status.data.busy && status.data.active_job ? (
                  <Badge tone="info" dot>
                    {status.data.active_job} running
                  </Badge>
                ) : undefined
              }
            />
            <div className="divide-y divide-slate-100">
              {status.data.recent_jobs.length === 0 ? (
                <div className="p-4">
                  <EmptyState
                    title="No jobs yet"
                    description="Run an action above to populate the execution history."
                    icon={<Activity className="h-6 w-6" />}
                  />
                </div>
              ) : (
                status.data.recent_jobs.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => openRecent(item)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-3">
                      <StatusPill status={item.status} />
                      <div>
                        <p className="text-xs font-semibold text-slate-800">{item.name}</p>
                        <p className="text-[11px] text-slate-500">{formatDateTime(item.created_at)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-slate-500">
                      {item.exit_code !== null && (
                        <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono">
                          exit {item.exit_code}
                        </span>
                      )}
                      <span className="hidden sm:inline">{item.log_count} log lines</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </Card>
        </>
      ) : null}

      <Modal
        open={confirmFull}
        onClose={() => setConfirmFull(false)}
        title="Run the full pipeline?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmFull(false)}>
              Cancel
            </Button>
            <Button onClick={() => run("full")} loading={pending === "full"} icon={<Rocket className="h-4 w-4" />}>
              Run full pipeline
            </Button>
          </>
        }
      >
        <div className="flex gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
          <p>
            This executes setup, data generation, <code className="font-mono">dbt build</code>, analyses and docs
            sequentially. It can take several minutes and will regenerate the synthetic dataset.
          </p>
        </div>
      </Modal>
    </div>
  );
}
