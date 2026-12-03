import { useEffect, useRef } from "react";
import { Terminal } from "lucide-react";
import type { JobLog } from "../services/api";
import { cn } from "../lib/cn";

const streamColor: Record<string, string> = {
  stdout: "text-slate-300",
  stderr: "text-rose-300",
  error: "text-rose-400",
  command: "text-brand-300",
  info: "text-emerald-300",
};

function timeOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-GB", { hour12: false });
}

export function LogViewer({
  logs,
  height = "h-80",
  emptyText = "No logs yet. Run an action to stream output here.",
  autoScroll = true,
}: {
  logs: JobLog[];
  height?: string;
  emptyText?: string;
  autoScroll?: boolean;
}) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (autoScroll && ref.current) {
      ref.current.scrollTop = ref.current.scrollHeight;
    }
  }, [logs.length, autoScroll]);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-800 bg-navy-950">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
          <Terminal className="h-3.5 w-3.5" />
          Execution log
        </div>
        <span className="text-[11px] text-slate-500">{logs.length} lines</span>
      </div>
      <div ref={ref} className={cn("overflow-auto p-3 font-mono text-[11.5px] leading-relaxed", height)}>
        {logs.length === 0 ? (
          <p className="text-slate-500">{emptyText}</p>
        ) : (
          logs.map((log, index) => (
            <div key={index} className="flex gap-2 whitespace-pre-wrap break-words">
              <span className="shrink-0 select-none text-slate-600">{timeOf(log.ts)}</span>
              <span className={cn(streamColor[log.stream] ?? "text-slate-300")}>
                {log.message}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
