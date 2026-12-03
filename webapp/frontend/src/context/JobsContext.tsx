import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, type JobResponse } from "../services/api";

function isTerminal(status: string): boolean {
  return status === "success" || status === "failed";
}

interface JobsContextValue {
  job: JobResponse | null;
  isRunning: boolean;
  isStarting: boolean;
  error: string | null;
  start: (action: string) => Promise<JobResponse>;
  startAndWait: (action: string) => Promise<JobResponse>;
  adopt: (job: JobResponse) => void;
  clear: () => void;
}

const JobsContext = createContext<JobsContextValue | null>(null);

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export function JobsProvider({ children }: { children: ReactNode }) {
  const [job, setJob] = useState<JobResponse | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const jobRef = useRef<JobResponse | null>(null);
  jobRef.current = job;

  const start = useCallback(async (action: string) => {
    setError(null);
    setIsStarting(true);
    try {
      const created = await api.runAction(action);
      setJob(created);
      return created;
    } catch (err) {
      setError(messageOf(err));
      throw err;
    } finally {
      setIsStarting(false);
    }
  }, []);

  const startAndWait = useCallback(
    async (action: string) => {
      const created = await start(action);
      let current = created;
      while (!isTerminal(current.status)) {
        await delay(700);
        current = await api.getJob(created.id);
        setJob(current);
      }
      return current;
    },
    [start],
  );

  useEffect(() => {
    if (!job || isTerminal(job.status)) return;
    const timer = window.setInterval(async () => {
      try {
        const updated = await api.getJob(job.id);
        setJob(updated);
      } catch {
        /* transient polling error */
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [job?.id, job?.status]);

  const adopt = useCallback((incoming: JobResponse) => {
    setError(null);
    setJob(incoming);
  }, []);

  const clear = useCallback(() => {
    setJob(null);
    setError(null);
  }, []);

  const value = useMemo<JobsContextValue>(
    () => ({
      job,
      isRunning: job !== null && !isTerminal(job.status),
      isStarting,
      error,
      start,
      startAndWait,
      adopt,
      clear,
    }),
    [job, isStarting, error, start, startAndWait, adopt, clear],
  );

  return <JobsContext.Provider value={value}>{children}</JobsContext.Provider>;
}

export function useJobs(): JobsContextValue {
  const ctx = useContext(JobsContext);
  if (!ctx) throw new Error("useJobs must be used within JobsProvider");
  return ctx;
}
