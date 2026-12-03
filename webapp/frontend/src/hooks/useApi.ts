import { useCallback, useEffect, useRef, useState } from "react";

interface UseApiResult<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

function messageOf(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export function useApi<T>(
  fn: () => Promise<T>,
  key: string,
  pollMs?: number,
): UseApiResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const reload = useCallback(() => {
    let active = true;
    setLoading(true);
    fnRef
      .current()
      .then((result) => {
        if (!active) return;
        setData(result);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;
        setError(messageOf(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const cancel = reload();
    return cancel;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, reload]);

  useEffect(() => {
    if (!pollMs) return;
    const timer = window.setInterval(() => {
      fnRef
        .current()
        .then((result) => {
          setData(result);
          setError(null);
        })
        .catch((err) => setError(messageOf(err)));
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [pollMs, key]);

  return { data, error, loading, reload };
}
