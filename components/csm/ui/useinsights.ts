"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GapInsight, InsightsResult, ModelOutput } from "@/backend/types/csm/csmInsights";

export type InsightsPayload = {
  source: "ai" | "template";
  output: ModelOutput;
  gapInsight: GapInsight | null;
  attempts: number;
  errors: string[];
  analysis: InsightsResult;
  generated_at: string;
};

export type InsightsState =
  | { kind: "loading" }
  | { kind: "idle" }
  | { kind: "ready"; payload: InsightsPayload }
  | { kind: "not_enough"; total: number; minimum: number }
  | { kind: "error"; message: string };

const errorMessage = (json: unknown, fallback: string): string => {
  const j = (json ?? {}) as { error?: unknown; message?: unknown };
  const e = j.error as { message?: unknown } | string | null | undefined;
  const m = typeof e === "string" ? e : e?.message ?? j.message;
  return typeof m === "string" && m ? m : fallback;
};

const isAbort = (e: unknown) => (e as { name?: string } | null)?.name === "AbortError";

export function useCsmInsights({
  officeId, dateFrom, dateTo,
}: { officeId: string; dateFrom: string; dateTo: string }) {
  const [state, setState] = useState<InsightsState>({ kind: "loading" });
  const [generating, setGenerating] = useState(false);
  const [retryIn, setRetryIn] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const stateRef = useRef(state);
  stateRef.current = state;
  const run = useRef(0); // responses from superseded requests are ignored
  const abort = useRef<AbortController | null>(null);

  const scopeParams = useCallback(() => {
    const p = new URLSearchParams();
    if (officeId) p.set("office_id", officeId); // "" would fail the server's uuid check
    if (dateFrom) p.set("date_from", dateFrom);
    if (dateTo) p.set("date_to", dateTo);
    return p;
  }, [officeId, dateFrom, dateTo]);

  // Read the cached result whenever the panel opens or the filters change. Never calls Gemini.
  useEffect(() => {
    const id = ++run.current;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setGenerating(false);
    setNotice(null);
    setState({ kind: "loading" });

    fetch(`/api/csm-response/insights?${scopeParams().toString()}`, { signal: ctrl.signal })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (id !== run.current) return;
        if (!res.ok) {
          setState({ kind: "error", message: errorMessage(json, "Couldn't load insights.") });
          return;
        }
        const d = json?.data;
        setState(d?.status === "cached" && d.result ? { kind: "ready", payload: d.result } : { kind: "idle" });
      })
      .catch((e) => {
        if (isAbort(e) || id !== run.current) return;
        setState({ kind: "error", message: "Couldn't load insights. Check your connection and try again." });
      });

    return () => ctrl.abort();
  }, [scopeParams]);

  useEffect(() => () => abort.current?.abort(), []);

  // Rate-limit countdown
  useEffect(() => {
    if (retryIn <= 0) return;
    const t = setTimeout(() => setRetryIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [retryIn]);

  const generate = useCallback(
    async (regenerate: boolean) => {
      const id = ++run.current;
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;

      const hadResult = stateRef.current.kind === "ready";
      setGenerating(true);
      setNotice(null);
      if (!hadResult) setState({ kind: "loading" });

      const fail = (message: string) => {
        if (hadResult) setNotice(message); // keep the result on screen
        else setState({ kind: "error", message });
      };

      try {
        const res = await fetch("/api/csm-response/insights", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: ctrl.signal,
          body: JSON.stringify({
            ...(officeId ? { office_id: officeId } : {}),
            ...(dateFrom ? { date_from: dateFrom } : {}),
            ...(dateTo ? { date_to: dateTo } : {}),
            regenerate,
          }),
        });
        const json = await res.json().catch(() => null);
        if (id !== run.current) return;

        if (res.status === 429) {
          setRetryIn(Number(res.headers.get("Retry-After")) || 30);
          if (!hadResult) setState({ kind: "idle" });
          return;
        }
        if (!res.ok) {
          fail(errorMessage(json, "Couldn't generate insights. Please try again."));
          return;
        }
        const d = json?.data;
        if (d?.status === "not_enough") {
          setState({ kind: "not_enough", total: Number(d.total_responses ?? 0), minimum: Number(d.minimum ?? 10) });
        } else if (d?.result) {
          setState({ kind: "ready", payload: d.result });
        } else {
          fail("Couldn't generate insights. Please try again.");
        }
      } catch (e) {
        if (isAbort(e) || id !== run.current) return;
        fail("Couldn't reach the server. Check your connection and try again.");
      } finally {
        if (id === run.current) setGenerating(false);
      }
    },
    [officeId, dateFrom, dateTo],
  );

  return { state, generating, retryIn, notice, generate };
}