import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { ApiError } from "./api.gen";
import { BackendUnavailableError } from "./lovable-api";

export type Load<T> =
  | { state: "loading" }
  | { state: "ready"; data: T }
  | { state: "failed"; message: string; canRetry: boolean };

/**
 * Loads a screen's data and keeps it fresh: on first show, each time the screen comes back into view, when the app
 * returns to the foreground, and on pull to refresh. A quiet refresh that fails keeps what the person is reading.
 */
export function useLoad<T>(fetcher: () => Promise<T>, failMessage: string, missingMessage?: string) {
  const [load, setLoad] = useState<Load<T>>({ state: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const loaded = useRef(false);
  const latest = useRef(fetcher);
  latest.current = fetcher;

  const refresh = useCallback(
    async (mode: "first" | "quiet" | "pull") => {
      if (mode === "first") setLoad({ state: "loading" });
      if (mode === "pull") setRefreshing(true);
      try {
        const data = await latest.current();
        loaded.current = true;
        setLoad({ state: "ready", data });
      } catch (error) {
        if (mode !== "quiet" || !loaded.current) {
          if (error instanceof BackendUnavailableError) {
            setLoad({ state: "failed", message: "Your projects aren't available here right now.", canRetry: false });
          } else if (missingMessage && error instanceof ApiError && (error.status === 404 || error.status === 403)) {
            setLoad({ state: "failed", message: missingMessage, canRetry: false });
          } else {
            setLoad({ state: "failed", message: failMessage, canRetry: true });
          }
        }
      } finally {
        setRefreshing(false);
      }
    },
    [failMessage, missingMessage],
  );

  useFocusEffect(
    useCallback(() => {
      void refresh(loaded.current ? "quiet" : "first");
    }, [refresh]),
  );
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh(loaded.current ? "quiet" : "first");
    });
    return () => subscription.remove();
  }, [refresh]);

  /** Shows a change at once; the next refresh reconciles with the server. */
  const setData = useCallback((update: (data: T) => T) => {
    setLoad((current) => (current.state === "ready" ? { state: "ready", data: update(current.data) } : current));
  }, []);

  return { load, refreshing, refresh, setData };
}
