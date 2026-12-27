"use client";

import { useEffect, useState } from "react";

/** Fetch JSON now and every `intervalMs`. On failure the last good data is kept and `failed` is set. */
export function usePolling<T>(url: string, intervalMs: number) {
  const [state, setState] = useState<{ data: T | null; failed: boolean }>({
    data: null,
    failed: false,
  });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const res = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: T = await res.json();
        if (!stopped) setState({ data, failed: false });
      } catch {
        if (!stopped) setState((prev) => ({ ...prev, failed: true }));
      }
      if (!stopped) timer = setTimeout(poll, intervalMs);
    }

    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [url, intervalMs]);

  return state;
}
