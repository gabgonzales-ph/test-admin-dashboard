"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  CSMStats, LogCursor, LogRowData, Office, RankingRow,
} from "../shared";
import type { CsmScope } from "./types";
import { memoFetch, useCsmDataVersion } from "@/lib/csm/csmData";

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

export function useRanking(args: { enabled: boolean; dateFrom: string; dateTo: string }) {
  const { enabled, dateFrom, dateTo } = args;
  const dataVersion = useCsmDataVersion();
  const [ranking, setRanking] = useState<RankingRow[]>([]);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    setRankingLoading(true);
    setRankingError(false);

    const params = new URLSearchParams();
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);

    fetch(`/api/csm-response/ranking?${params.toString()}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("ranking failed");
        const json = await res.json();
        const rows: RankingRow[] = (json.data ?? []).map((r: RankingRow) => ({
          ...r,
          total_responses: Number(r.total_responses ?? 0),
          awareness: r.awareness === null ? null : Number(r.awareness),
          visibility: r.visibility === null ? null : Number(r.visibility),
          helpfulness: r.helpfulness === null ? null : Number(r.helpfulness),
          sqd0: r.sqd0 === null ? null : Number(r.sqd0),
        }));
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

/* ---------- Response logs (paged by cursor) ---------- */

export function useLogs(args: { active: boolean; officeId: string; dateFrom: string; dateTo: string }) {
  const { active, officeId, dateFrom, dateTo } = args;
  const dataVersion = useCsmDataVersion();
  const [logs, setLogs] = useState<LogRowData[]>([]);
  const [cursor, setCursor] = useState<LogCursor | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const fetchLogs = useCallback(
    async (from?: LogCursor | null) => {
      setLoading(true);
      setError(false);
      try {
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
        const rows: LogRowData[] = json.data?.rows ?? [];
        setLogs((prev) => (from ? [...prev, ...rows] : rows));
        setCursor(json.data?.next_cursor ?? null);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    },
    // dataVersion: a saved Manual Entry must reload the first page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [officeId, dateFrom, dateTo, dataVersion],
  );

  useEffect(() => {
    if (active) {
      setLogs([]);
      setCursor(null);
      fetchLogs(null);
    }
  }, [active, fetchLogs]);

  const loadMore = useCallback(() => {
    if (cursor) fetchLogs(cursor);
  }, [cursor, fetchLogs]);

  return { logs, hasMore: Boolean(cursor), loading, error, loadMore };
}
