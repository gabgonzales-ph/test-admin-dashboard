"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CSMStats, LogCursor, LogRowData, Office, RankingRow,
} from "../shared";
import type { CsmScope } from "./types";
import { getLogsCache, memoFetch, peekMemo, setLogsCache, useCsmDataVersion } from "@/lib/csm/csmData";

/* ---------- Scope: who am I in CSM terms ---------- */
// Cached for the session and shared by every caller. Scope is per user, so call
// clearMemo() (lib/csm/csmData) when the user logs out.

export function useCsmScope() {
  const [scope, setScope] = useState<CsmScope | null>(null);
  const [scopeError, setScopeError] = useState<string | null>(null);

  useEffect(() => {
    let off = false;
    memoFetch("csm:scope", async () => {
      const res = await fetch("/api/csm-response/scope");
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(json?.error?.message ?? json?.message ?? "Couldn't load your CSM access.");
      }
      return json.data as CsmScope;
    })
      .then((d) => { if (!off) setScope(d); })
      .catch((e) => {
        if (!off) setScopeError(e instanceof Error ? e.message : "Couldn't load your CSM access.");
      });
    return () => { off = true; };
  }, []);

  return { scope, scopeError, restricted: scope?.restricted ?? false };
}

/* ---------- Offices ---------- */

export function useOffices() {
  const [offices, setOffices] = useState<Office[]>([]);

  useEffect(() => {
    let off = false;
    memoFetch("csm:offices", () =>
      fetch("/api/offices")
        .then((r) => r.json())
        .then((res) => (res.data ?? []) as Office[]),
    )
      .then((d) => { if (!off) setOffices(d); })
      .catch(() => { if (!off) setOffices([]); });
    return () => { off = true; };
  }, []);

  return offices;
}

/* ---------- Years that have responses (newest first, always includes the current year) ---------- */

export function useYears(thisYear: number) {
  const [years, setYears] = useState<number[]>([thisYear]);
  const dataVersion = useCsmDataVersion();

  useEffect(() => {
    let off = false;
    memoFetch("csm:years", () =>
      fetch("/api/csm-response/years")
        .then((r) => r.json())
        .then((res) => (res.data ?? []) as unknown[]),
    )
      .then((raw) => {
        const list = raw.map(Number).filter(Number.isFinite);
        if (!off) setYears(Array.from(new Set([thisYear, ...list])).sort((a, b) => b - a));
      })
      .catch(() => { if (!off) setYears([thisYear]); });
    return () => { off = true; };
  }, [thisYear, dataVersion]);

  return years;
}

/* ---------- Stats (live records for the selected date range) ---------- */

export function useCsmStats(args: {
  scope: CsmScope | null;
  officeId: string;
  dateFrom: string;
  dateTo: string;
}) {
  const { scope, officeId, dateFrom, dateTo } = args;
  const dataVersion = useCsmDataVersion(); // bumps after a Manual Entry is saved
  const [stats, setStats] = useState<CSMStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!scope) return; // wait until we know which office(s) this user may see
    let cancelled = false;

    (async () => {
      setLoading(true);
      setError(false);

      try {
        const params = new URLSearchParams();
        if (officeId) params.set("office_id", officeId);
        if (dateFrom) params.set("date_from", dateFrom);
        if (dateTo) params.set("date_to", dateTo);
        const res = await fetch(`/api/csm-response/stats?${params.toString()}`);
        const json = await res.json();
        if (!cancelled) setStats(json.data ?? null);
      } catch {
        if (!cancelled) {
          setStats(null);
          setError(true);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [scope, officeId, dateFrom, dateTo, dataVersion]);

  return { stats, loading, error };
}

/* ---------- Office ranking (full-access users only) ---------- */

// Cached per date range for RANKING_TTL_MS through the shared session cache (lib/csm/csmData), which
// also shares one in-flight request between callers and never keeps a failed one. The rows are
// office-level aggregates (no respondent data). bumpCsmData() and clearMemo() (logout) clear them.
// Responses saved by the public form do not bump, so figures can be up to a minute behind.
const RANKING_TTL_MS = 60_000;

export function useRanking(args: { enabled: boolean; dateFrom: string; dateTo: string }) {
  const { enabled, dateFrom, dateTo } = args;
  const dataVersion = useCsmDataVersion();
  const [ranking, setRanking] = useState<RankingRow[]>([]);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const key = `csm:ranking|${dateFrom}|${dateTo}`;

    // A fresh cached range is shown at once, with no loading state and no request.
    const hit = peekMemo<RankingRow[]>(key, RANKING_TTL_MS);
    if (hit) {
      setRanking(hit.value);
      setRankingError(false);
      setRankingLoading(false);
      return;
    }

    let cancelled = false;
    setRankingLoading(true);
    setRankingError(false);

    memoFetch(
      key,
      async () => {
        const params = new URLSearchParams();
        if (dateFrom) params.set("date_from", dateFrom);
        if (dateTo) params.set("date_to", dateTo);
        const res = await fetch(`/api/csm-response/ranking?${params.toString()}`);
        if (!res.ok) throw new Error("ranking failed");
        const json = await res.json();
        return (json.data ?? []).map((r: RankingRow) => ({
          ...r,
          total_responses: Number(r.total_responses ?? 0),
          awareness: r.awareness === null ? null : Number(r.awareness),
          visibility: r.visibility === null ? null : Number(r.visibility),
          helpfulness: r.helpfulness === null ? null : Number(r.helpfulness),
          sqd0: r.sqd0 === null ? null : Number(r.sqd0),
        })) as RankingRow[];
      },
      RANKING_TTL_MS,
    )
      .then((rows) => {
        if (!cancelled) setRanking(rows);
      })
      .catch(() => {
        if (!cancelled) {
          setRanking([]);
          setRankingError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setRankingLoading(false);
      });

    return () => { cancelled = true; };
  }, [enabled, dateFrom, dateTo, dataVersion]);

  return { ranking, rankingLoading, rankingError };
}

/* ---------- Response logs (paged by cursor, cached in memory) ---------- */
// Rows hold respondent PII, so the cache is memory-only (lib/csm/csmData) and is cleared by
// bumpCsmData() and by clearMemo() on logout. A range loaded less than LOGS_FRESH_MS ago is shown
// as is; an older one is shown at once while its first page is refreshed quietly; past
// LOGS_MAX_AGE_MS it is dropped and loaded again. The key includes the user's scope, so accounts
// with different access never share rows.

const LOGS_FRESH_MS = 60_000;
const LOGS_MAX_AGE_MS = 10 * 60_000;

export function useLogs(args: { active: boolean; officeId: string; dateFrom: string; dateTo: string }) {
  const { active, officeId, dateFrom, dateTo } = args;
  const { scope } = useCsmScope(); // shared session cache, so this costs no extra request
  const dataVersion = useCsmDataVersion();
  const [logs, setLogs] = useState<LogRowData[]>([]);
  const [cursor, setCursor] = useState<LogCursor | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const reqId = useRef(0); // only the latest request may update state or the cache
  const moreInFlight = useRef(false); // Load more is async state, so guard double clicks with a ref

  // Restricted users share one entry per office; full-access users share one "all" scope.
  const scopeKey = scope ? (scope.restricted ? `own:${scope.office_id ?? ""}` : "all") : null;
  const cacheKey = scopeKey === null ? null : `csm:logs|${scopeKey}|${officeId}|${dateFrom}|${dateTo}`;

  const requestPage = useCallback(
    async (from: LogCursor | null) => {
      const params = new URLSearchParams({ limit: "20" });
      if (officeId) params.set("office_id", officeId);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      if (from) {
        params.set("cursor_created_at", from.created_at);
        params.set("cursor_id", String(from.id));
      }
      const res = await fetch(`/api/csm-response/logs?${params.toString()}`);
      if (!res.ok) throw new Error("logs failed");
      const json = await res.json();
      return {
        rows: (json.data?.rows ?? []) as LogRowData[],
        next: (json.data?.next_cursor ?? null) as LogCursor | null,
      };
    },
    [officeId, dateFrom, dateTo],
  );

  // dataVersion: a saved Manual Entry clears the cache (bumpCsmData), so this run is a miss.
  useEffect(() => {
    if (!active || !cacheKey) return;
    const id = ++reqId.current;
    const hit = getLogsCache<LogRowData, LogCursor>(cacheKey, LOGS_MAX_AGE_MS);

    if (hit) {
      setLogs(hit.rows);
      setCursor(hit.cursor);
      setError(false);
      setLoading(false);
      if (Date.now() - hit.t < LOGS_FRESH_MS) return;

      // Older than the fresh window: keep showing the cached rows and refresh the first page.
      requestPage(null)
        .then(({ rows, next }) => {
          if (id !== reqId.current) return;
          const unchanged = rows.length <= hit.rows.length && rows.every((r, i) => r.id === hit.rows[i].id);
          if (unchanged) {
            // Same newest rows (they never change once saved): keep every loaded page.
            setLogsCache<LogRowData, LogCursor>(cacheKey, { ...hit, t: Date.now() });
            return;
          }
          setLogsCache<LogRowData, LogCursor>(cacheKey, { rows, cursor: next, t: Date.now() });
          setLogs(rows);
          setCursor(next);
        })
        .catch(() => {}); // keep the cached rows; the next open retries
      return;
    }

    setLogs([]);
    setCursor(null);
    setError(false);
    setLoading(true);
    requestPage(null)
      .then(({ rows, next }) => {
        if (id !== reqId.current) return;
        setLogsCache<LogRowData, LogCursor>(cacheKey, { rows, cursor: next, t: Date.now() });
        setLogs(rows);
        setCursor(next);
      })
      .catch(() => {
        if (id === reqId.current) setError(true);
      })
      .finally(() => {
        if (id === reqId.current) setLoading(false);
      });
  }, [active, cacheKey, dataVersion, requestPage]);

  const loadMore = useCallback(async () => {
    if (!cursor || !cacheKey || moreInFlight.current) return;
    moreInFlight.current = true;
    const id = ++reqId.current; // supersedes any quiet refresh still running
    const from = cursor;
    setLoading(true);
    setError(false);
    try {
      const { rows, next } = await requestPage(from);
      // Add the page to the cache only if the entry still ends at the cursor it was loaded from;
      // a refresh or bump in the meantime may have replaced it.
      const prev = getLogsCache<LogRowData, LogCursor>(cacheKey, LOGS_MAX_AGE_MS);
      if (prev && prev.cursor?.id === from.id) {
        setLogsCache<LogRowData, LogCursor>(cacheKey, { rows: [...prev.rows, ...rows], cursor: next, t: prev.t });
      }
      if (id === reqId.current) {
        setLogs((p) => [...p, ...rows]);
        setCursor(next);
      }
    } catch {
      if (id === reqId.current) setError(true);
    } finally {
      moreInFlight.current = false;
      if (id === reqId.current) setLoading(false);
    }
  }, [cursor, cacheKey, requestPage]);

  // While the scope is still loading nothing can be shown yet, so report loading instead of "empty".
  return { logs, hasMore: Boolean(cursor), loading: loading || (active && cacheKey === null), error, loadMore };
}