import { Activity, Clock } from "lucide-react";
import type { JobResponse } from "../services/api";
import { formatDateTime } from "../lib/format";
import { Card, StatusPill } from "./ui";
import { LogViewer } from "./LogViewer";

function durationOf(job: JobResponse): string | null {
  if (!job.started_at || !job.finished_at) return null;
  const start = new Date(job.started_at).getTime();
  const end = new Date(job.finished_at).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return `${((end - start) / 1000).toFixed(2)}s`;
}

export function JobSummaryBar({ job }: { job: JobResponse }) {
  const duration = durationOf(job);
  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-200 bg-brand-50 text-brand-600">
          <Activity className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-slate-900">{job.name}</p>
          <p className="text-xs text-slate-500">
            {job.started_at ? `Started ${formatDateTime(job.started_at)}` : "Queued"}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <StatusPill status={job.status} />
        {job.exit_code !== null && (
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono">
            exit {job.exit_code}
          </span>
        )}
        {duration && (
          <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1">
            <Clock className="h-3 w-3" /> {duration}
          </span>
        )}
      </div>
    </Card>
  );
}

export function JobPanel({ job, height }: { job: JobResponse; height?: string }) {
  return (
    <div className="space-y-3">
      <JobSummaryBar job={job} />
      <LogViewer logs={job.logs} height={height} />
    </div>
  );
}
