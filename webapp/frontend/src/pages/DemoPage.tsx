import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  FileWarning,
  Hammer,
  RotateCcw,
  Rocket,
  ShieldCheck,
} from "lucide-react";
import { api } from "../services/api";
import { useApi } from "../hooks/useApi";
import { useJobs } from "../context/JobsContext";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  ErrorState,
  Modal,
  PageHeader,
  Spinner,
  StatusPill,
} from "../components/ui";
import { JobPanel } from "../components/JobStatus";
import { LogViewer } from "../components/LogViewer";
import { formatNumber } from "../lib/format";

type ConfirmAction = "break" | "restore" | "full" | null;

export default function DemoPage() {
  const status = useApi(api.demoStatus, "demo-status", 3000);
  const { job, isRunning, isStarting, error: jobError, start, adopt } = useJobs();
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const busy = isRunning || isStarting || working !== null || Boolean(status.data?.busy);

  const breakData = async () => {
    if (!status.data) return;
    setWorking("break");
    setActionError(null);
    try {
      const result = await api.demoBreak();
      adopt(result.job);
      status.reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setWorking(null);
      setConfirm(null);
    }
  };

  const restoreData = async () => {
    if (!status.data) return;
    setWorking("restore");
    setActionError(null);
    try {
      const result = await api.demoRestore();
      adopt(result.job);
      status.reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : String(err));
    } finally {
      setWorking(null);
      setConfirm(null);
    }
  };

  const runFull = async () => {
    setActionError(null);
    try {
      await start("full");
    } catch {
      /* surfaced through jobError */
    } finally {
      setConfirm(null);
    }
  };

  const demo = status.data;
  const broken = demo?.state === "broken";

  return (
    <div>
      <PageHeader
        eyebrow="Live demonstration"
        title="Break it, then fix it"
        subtitle="Inject a data defect into the synthetic source, watch the quality gate fail, then restore from backup and rebuild."
        actions={
          <Button
            variant="secondary"
            icon={<Rocket className="h-4 w-4" />}
            onClick={() => setConfirm("full")}
            disabled={busy}
          >
            Run full pipeline
          </Button>
        }
      />

      {status.error && <ErrorState message={status.error} onRetry={status.reload} />}
      {actionError && (
        <div className="mb-4">
          <ErrorState message={actionError} />
        </div>
      )}
      {jobError && (
        <div className="mb-4">
          <ErrorState message={jobError} />
        </div>
      )}

      {status.loading && !demo ? (
        <Spinner label="Inspecting demo state…" />
      ) : demo ? (
        <>
          <Card className="mb-4 overflow-hidden">
            <div
              className={
                broken
                  ? "flex flex-col gap-3 bg-rose-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                  : "flex flex-col gap-3 bg-emerald-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              }
            >
              <div className="flex items-center gap-3">
                <div
                  className={
                    broken
                      ? "flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 text-rose-600"
                      : "flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600"
                  }
                >
                  {broken ? <FileWarning className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">
                      {broken ? "Source data is broken" : "Source data is healthy"}
                    </p>
                    <StatusPill status={broken ? "failed" : "healthy"} />
                  </div>
                  <p className="text-xs text-slate-600">
                    {broken
                      ? `${formatNumber(demo.negative_price_rows)} negative price row(s) detected in the source seed.`
                      : `Min price ${demo.min_price !== null ? Number(demo.min_price).toFixed(2) : "—"} · no negative prices.`}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                <Badge tone={demo.seed_exists ? "success" : "danger"} dot>
                  seed {demo.seed_exists ? "present" : "missing"}
                </Badge>
                <Badge tone={demo.backup_exists ? "info" : "warning"} dot>
                  backup {demo.backup_exists ? "ready" : "absent"}
                </Badge>
              </div>
            </div>
          </Card>

          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <Card className="flex flex-col">
              <CardHeader
                title="Act 1 · Break the data"
                subtitle="Inject a single invalid amount into raw_order_items"
                actions={<Badge tone="danger">expected failure</Badge>}
              />
              <div className="flex flex-1 flex-col gap-3 px-5 py-4">
                <div className="flex gap-2 text-xs text-slate-600">
                  <Database className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <p>
                    The demo rewrites the first positive item price to{" "}
                    <code className="rounded bg-slate-100 px-1 font-mono text-[11px]">-10.00</code> in{" "}
                    <code className="rounded bg-slate-100 px-1 font-mono text-[10px]">seeds/raw_order_items.csv</code>,
                    after copying the original into <span className="font-mono text-[10px]">outputs/_demo_backup/</span>.
                  </p>
                </div>
                <div className="flex gap-2 text-xs text-slate-600">
                  <Hammer className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <p>
                    A <span className="font-mono text-[11px]">dbt build</span> then runs and should fail on{" "}
                    <span className="font-mono text-[11px]">assert_positive_amounts</span>.
                  </p>
                </div>
                <div className="mt-auto flex items-center gap-2 pt-2">
                  <Button
                    variant="danger"
                    icon={<FileWarning className="h-4 w-4" />}
                    onClick={() => setConfirm("break")}
                    disabled={busy || !demo.can_break}
                    loading={working === "break"}
                  >
                    Break the data
                  </Button>
                  {!demo.can_break && !busy && (
                    <span className="text-[11px] text-slate-400">Already broken or seed missing</span>
                  )}
                </div>
              </div>
            </Card>

            <Card className="flex flex-col">
              <CardHeader
                title="Act 2 · Fix it"
                subtitle="Restore the backup and rebuild the warehouse"
                actions={<Badge tone="success">expected recovery</Badge>}
              />
              <div className="flex flex-1 flex-col gap-3 px-5 py-4">
                <div className="flex gap-2 text-xs text-slate-600">
                  <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <p>
                    Restoring copies <span className="font-mono text-[10px]">raw_order_items.csv</span> back from the
                    backup, then executes <span className="font-mono text-[11px]">dbt build</span> to rebuild models and
                    re-run every test.
                  </p>
                </div>
                <div className="flex gap-2 text-xs text-slate-600">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <p>
                    On success the quality gate returns to green and the dashboard KPIs reflect healthy data again.
                  </p>
                </div>
                <div className="mt-auto flex items-center gap-2 pt-2">
                  <Button
                    variant="success"
                    icon={<RotateCcw className="h-4 w-4" />}
                    onClick={() => setConfirm("restore")}
                    disabled={busy || !demo.can_restore}
                    loading={working === "restore"}
                  >
                    Restore &amp; rebuild
                  </Button>
                  {!demo.can_restore && !busy && (
                    <span className="text-[11px] text-slate-400">Nothing to restore</span>
                  )}
                </div>
              </div>
            </Card>
          </div>

          <Card className="mb-4 p-4">
            <div className="flex items-start gap-2 text-[11px] text-slate-500">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p>
                Demo operations only touch the synthetic seed file and are automatically repaired on server startup if
                the app is interrupted mid-demo. Never point this at production data.
              </p>
            </div>
          </Card>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Execution output</h2>
              {job && <StatusPill status={job.status} />}
            </div>
            {job ? (
              <JobPanel job={job} height="h-80" />
            ) : (
              <Card className="p-3">
                <LogViewer logs={[]} height="h-72" emptyText="Break or restore the data to stream the dbt build log here." />
              </Card>
            )}
          </div>
        </>
      ) : null}

      <Modal
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={
          confirm === "break"
            ? "Break the source data?"
            : confirm === "restore"
              ? "Restore and rebuild?"
              : "Run the full pipeline?"
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            {confirm === "break" && (
              <Button variant="danger" onClick={breakData} loading={working === "break"} icon={<FileWarning className="h-4 w-4" />}>
                Inject defect
              </Button>
            )}
            {confirm === "restore" && (
              <Button variant="success" onClick={restoreData} loading={working === "restore"} icon={<RotateCcw className="h-4 w-4" />}>
                Restore &amp; rebuild
              </Button>
            )}
            {confirm === "full" && (
              <Button onClick={runFull} loading={isStarting} icon={<Rocket className="h-4 w-4" />}>
                Run full pipeline
              </Button>
            )}
          </>
        }
      >
        {confirm === "break" && (
          <p>
            A backup of the current seed will be created, then one item price is set to -10.00 and{" "}
            <span className="font-mono">dbt build</span> is executed. The build is expected to fail.
          </p>
        )}
        {confirm === "restore" && (
          <p>
            The original seed is restored from backup and <span className="font-mono">dbt build</span> runs again. This
            should return all 94 checks to passing.
          </p>
        )}
        {confirm === "full" && (
          <p>
            This reruns setup, data generation, <span className="font-mono">dbt build</span>, analyses and docs, and
            will regenerate the synthetic dataset.
          </p>
        )}
      </Modal>
    </div>
  );
}
