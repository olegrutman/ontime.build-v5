import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { ApiError, getReport } from "./api.gen";
import { BackendUnavailableError } from "./lovable-api";
import { fetchKey, keepReport, recallReport, type Report, REPORT_RETRY_MS, reportIsFresh, type ReportQuery, shouldRetryReport } from "./reports";

// The report is a heavy calculation: one request per query at a time, shared by every screen that asks for it.
const underway = new Map<string, Promise<Report>>();
function fetchReport(key: string, query: ReportQuery): Promise<Report> {
  const running = underway.get(key);
  if (running) return running;
  const ask = () => getReport({ start: query.start, end: query.end, ...(query.projectId ? { projectId: query.projectId } : {}) });
  // The calculation can run out of time while the backend is busy; a second try a moment later usually lands.
  const request = ask()
    .catch(async (error: unknown) => {
      if (!shouldRetryReport(error instanceof ApiError ? error.status : null, error instanceof BackendUnavailableError)) throw error;
      await new Promise<void>((resolve) => setTimeout(() => resolve(), REPORT_RETRY_MS));
      return ask();
    })
    .finally(() => underway.delete(key));
  underway.set(key, request);
  return request;
}

/**
 * One report, kept fresh: it loads when the screen shows and whenever its period or project changes; Billed / Cash
 * and the pending switch read the copy already here. A report already seen in
 * this session shows at once while the fresh copy is on its way, and an answer for an earlier query is dropped.
 */
export function useReport(query: ReportQuery | null) {
  const key = query ? fetchKey(query) : null;
  const [shown, setShown] = useState<{ key: string; data: Report } | null>(() => {
    const hit = recallReport(key);
    return key && hit ? { key, data: hit } : null;
  });
  const [failure, setFailure] = useState<{ message: string; canRetry: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const turn = useRef(0);
  const latest = useRef(query);
  latest.current = query;

  const run = useCallback(
    async (mode: "auto" | "pull") => {
      const asked = latest.current;
      if (!asked || !key) return;
      const mine = ++turn.current;
      const hit = recallReport(key);
      if (hit) setShown({ key, data: hit });
      setFailure(null);
      // Coming back to a report just loaded, or switching back to one, asks for nothing; pulling down always does.
      if (hit && mode === "auto" && reportIsFresh(key)) {
        setBusy(false);
        return;
      }
      setBusy(true);
      if (mode === "pull") setRefreshing(true);
      try {
        const data = await fetchReport(key, asked);
        keepReport(key, data);
        if (mine === turn.current) setShown({ key, data });
      } catch (error) {
        // A quiet refresh that fails keeps what the person is reading.
        if (mine === turn.current && !recallReport(key)) {
          if (error instanceof BackendUnavailableError) setFailure({ message: "Reports aren't available here right now.", canRetry: false });
          else if (error instanceof ApiError && (error.status === 404 || error.status === 403))
            setFailure({ message: "This report isn't available to your account.", canRetry: false });
          else setFailure({ message: "Couldn't load the report. Check your connection.", canRetry: true });
        }
      } finally {
        if (mine === turn.current) {
          setBusy(false);
          setRefreshing(false);
        }
      }
    },
    [key],
  );

  useFocusEffect(
    useCallback(() => {
      void run("auto");
    }, [run]),
  );

  return {
    /** The report for this exact query, once it is here. */
    report: shown && shown.key === key ? shown.data : null,
    /** The report for the query before this one, kept on screen while the new one loads. */
    earlier: shown && shown.key !== key ? shown.data : null,
    failure,
    busy,
    refreshing,
    reload: run,
    key,
  };
}
