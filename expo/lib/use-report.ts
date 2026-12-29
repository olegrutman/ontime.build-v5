import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { ApiError, getReport } from "./api.gen";
import { BackendUnavailableError } from "./lovable-api";
import { keepReport, recallReport, type Report, reportIsFresh, type ReportQuery, reportKey } from "./reports";

// The report is a heavy calculation: one request per query at a time, shared by every screen that asks for it.
const underway = new Map<string, Promise<Report>>();
function fetchReport(key: string, query: ReportQuery): Promise<Report> {
  const running = underway.get(key);
  if (running) return running;
  const request = getReport(query).finally(() => underway.delete(key));
  underway.set(key, request);
  return request;
}

/**
 * One report, kept fresh: it loads when the screen shows and whenever the query changes. A report already seen in
 * this session shows at once while the fresh copy is on its way, and an answer for an earlier query is dropped.
 */
export function useReport(query: ReportQuery | null) {
  const key = query ? reportKey(query) : null;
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
