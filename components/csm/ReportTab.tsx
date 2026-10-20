"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ClipboardCheck, Eye, EyeOff, LayoutDashboard, List, Trophy, Users2, Hash } from "lucide-react";

import { CSMHeader, type ExportFormat } from "./ui/header";
import { StatCard, CCStatCard } from "./ui/statcards";
import { Card, DemoTable, CCTable, SkeletonRows, EmptyRow } from "./ui/tables";
import { LogsPanel } from "./ui/logs";
import { GenerateQr } from "./ui/qrmodal";
import { downloadQrs } from "./ui/qrdownload";
import { RankingView } from "./ui/ranking";
import { InsightsPanel } from "./ui/insights";
import { InsightsFab } from "./ui/InsightsFab";

import {
  AGE_LABELS, CC1_LABELS, CC2_LABELS, CC3_LABELS, CC_EXCLUDED, SQD0_LEGEND, SQD_COLUMNS, SQD_LABELS,
  ccBreakdown, distributePct, fmtDate, fmtPct, fmtPct2, getCurrentYear, interpret, ratingTone, titleCase,
  type ArchiveYear, type CCItem, type CSMStats, type LogCursor, type LogRowData, type Mode,
  type Office, type RankingRow,
} from "./shared";

type CsmScope = {
  restricted: boolean;
  office_id: string | null;
  office_slug: string | null;
  office_name: string | null;
};

export default function ReportTab() {
  const thisYear = getCurrentYear();

  const [scope, setScope] = useState<CsmScope | null>(null);
  const [scopeError, setScopeError] = useState<string | null>(null);
  const restricted = scope?.restricted ?? false;

  const [offices, setOffices] = useState<Office[]>([]);
  const [officeId, setOfficeId] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>(`${thisYear}-01-01`);
  const [dateTo, setDateTo] = useState<string>(`${thisYear}-12-31`);
  const [stats, setStats] = useState<CSMStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const [mode, setMode] = useState<Mode>("current");
  const [archiveYears, setArchiveYears] = useState<ArchiveYear[]>([]);
  const [archiveYear, setArchiveYear] = useState<number | null>(null);
  const [noArchive, setNoArchive] = useState(false);

  const [showUnavailed, setShowUnavailed] = useState(false);

  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState<LogRowData[]>([]);
  const [logsCursor, setLogsCursor] = useState<LogCursor | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState(false);
  const logsBtnRef = useRef<HTMLButtonElement>(null);
  const [showInsights, setShowInsights] = useState(false);
const insightsBtnRef = useRef<HTMLButtonElement>(null);

  const reduceMotion = useReducedMotion();

  const [showQr, setShowQr] = useState(false);

  const [view, setView] = useState<"dashboard" | "ranking">("dashboard");
  const [ranking, setRanking] = useState<RankingRow[]>([]);
  const [rankingLoading, setRankingLoading] = useState(false);
  const [rankingError, setRankingError] = useState(false);

  /* ---------- Scope ---------- */

  useEffect(() => {
    fetch("/api/csm-response/scope")
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(json?.error?.message ?? json?.message ?? "Couldn't load your CSM access.");
        }
        const s: CsmScope = json.data;
        setScope(s);
        if (s.restricted && s.office_id) setOfficeId(s.office_id);
      })
      .catch((e) => setScopeError(e instanceof Error ? e.message : "Couldn't load your CSM access."));
  }, []);

  const setOfficeLocked = useCallback(
    (id: string) => { if (!restricted) setOfficeId(id); },
    [restricted]
  );

  useEffect(() => {
    fetch("/api/offices")
      .then((r) => r.json())
      .then((res) => setOffices(res.data ?? []))
      .catch(() => setOffices([]));
  }, []);

  useEffect(() => {
    fetch("/api/csm-response/archives")
      .then((r) => r.json())
      .then((res) => {
        const years: ArchiveYear[] = res.data ?? [];
        setArchiveYears(years);
        if (years.length) setArchiveYear(years[0].year);
      })
      .catch(() => setArchiveYears([]));
  }, []);

  /* ---------- Stats ---------- */

  const fetchStats = useCallback(async () => {
    if (!scope) return; // wait until we know which office(s) this user may see
    setLoading(true);
    setError(false);
    setNoArchive(false);

    try {
      if (mode === "archive") {
        if (archiveYear === null) {
          setStats(null);
          return;
        }
        const params = new URLSearchParams();
        if (officeId) params.set("office_id", officeId);
        const res = await fetch(`/api/csm-response/archives/${archiveYear}?${params.toString()}`);
        if (res.status === 404) {
          setStats(null);
          setNoArchive(true);
          return;
        }
        const json = await res.json();
        setStats(json.data ?? null);
        return;
      }

      const params = new URLSearchParams();
      if (officeId) params.set("office_id", officeId);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      const res = await fetch(`/api/csm-response/stats?${params.toString()}`);
      const json = await res.json();
      setStats(json.data ?? null);
    } catch {
      setStats(null);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [scope, mode, archiveYear, officeId, dateFrom, dateTo]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  /* ---------- Ranking (full-access users only) ---------- */

  useEffect(() => {
    if (restricted || view !== "ranking" || mode !== "current") return;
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
  }, [restricted, view, mode, dateFrom, dateTo]);

  useEffect(() => { if (mode === "archive") setView("dashboard"); }, [mode]);
  useEffect(() => { if (mode === "archive") setShowInsights(false); }, [mode]);
  useEffect(() => { if (restricted) setView("dashboard"); }, [restricted]);

  const toggleRanking = useCallback(() => {
    if (restricted) return;
    if (view === "ranking") {
      setView("dashboard");
      return;
    }
    setOfficeId("");
    setView("ranking");
  }, [view, restricted]);

  const selectOfficeFromRanking = useCallback((id: string) => {
    setOfficeId(id);
    setView("dashboard");
  }, []);

  /* ---------- Export ---------- */

  const exportFile = useCallback(async (format: ExportFormat) => {
    if (exporting || (mode === "archive" && noArchive)) return;
    setExporting(true);
    setExportError(null);
    const kind = format === "excel" ? "Excel template" : "CSV file";
    try {
      const params = new URLSearchParams();
      if (officeId) params.set("office_id", officeId);

      const suffix = format === "excel" ? "/excel" : "";
      let url = `/api/csm-response/export${suffix}`;
      if (mode === "archive") {
        if (archiveYear === null) return;
        url = `/api/csm-response/archives/${archiveYear}/export${suffix}`;
      } else {
        if (dateFrom) params.set("date_from", dateFrom);
        if (dateTo) params.set("date_to", dateTo);
      }

      const res = await fetch(`${url}?${params.toString()}`);
      if (!res.ok) {
        let message = `Couldn't generate the ${kind}. Please try again.`;
        try {
          const body = await res.json();
          const serverMessage =
            body?.error?.message ?? body?.message ?? (typeof body?.error === "string" ? body.error : null);
          if (typeof serverMessage === "string" && serverMessage) message = serverMessage;
        } catch {
          /* non-JSON error body: keep the default message */
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition");
      const match = disposition?.match(/filename="([^"]+)"/);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = match?.[1] ?? (format === "excel" ? "CSM_Tally_Sheet.xlsx" : "CSM_Tally_Sheet.csv");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      setExportError(
        err instanceof Error && err.message ? err.message : `Couldn't generate the ${kind}. Please try again.`
      );
    } finally {
      setExporting(false);
    }
  }, [officeId, dateFrom, dateTo, exporting, mode, archiveYear, noArchive]);

  // Full access: pick offices in the modal. Restricted: download their own QR directly.
  const handleGenerateQr = useCallback(async () => {
    if (!restricted) {
      setShowQr(true);
      return;
    }
    if (!scope?.office_id || !scope.office_slug) {
      setExportError("Your office couldn't be found. Contact an administrator.");
      return;
    }
    setExporting(true);
    setExportError(null);
    try {
      await downloadQrs([
        { id: scope.office_id, name: scope.office_name ?? scope.office_slug, slug: scope.office_slug },
      ]);
    } catch (e) {
      setExportError(
        e instanceof Error && e.message ? e.message : "Couldn't download the QR code. Please try again."
      );
    } finally {
      setExporting(false);
    }
  }, [restricted, scope]);

  const exportDisabled = mode === "archive" && (loading || noArchive || archiveYear === null);
  const exportDisabledReason =
    mode !== "archive" ? undefined
    : archiveYear === null ? "No archives yet"
    : noArchive ? "No archived data for this office"
    : undefined;

  const archivedAt = archiveYears.find((y) => y.year === archiveYear)?.archived_at;

  /* ---------- Recent responses log ---------- */

  const fetchLogs = useCallback(
    async (cursor?: LogCursor | null) => {
      setLogsLoading(true);
      setLogsError(false);
      try {
        const params = new URLSearchParams({ limit: "20" });
        if (officeId) params.set("office_id", officeId);
        if (dateFrom) params.set("date_from", dateFrom);
        if (dateTo) params.set("date_to", dateTo);
        if (cursor) {
          params.set("cursor_created_at", cursor.created_at);
          params.set("cursor_id", String(cursor.id));
        }
        const res = await fetch(`/api/csm-response/logs?${params.toString()}`);
        if (!res.ok) throw new Error("logs failed");
        const json = await res.json();
        const rows: LogRowData[] = json.data?.rows ?? [];
        setLogs((prev) => (cursor ? [...prev, ...rows] : rows));
        setLogsCursor(json.data?.next_cursor ?? null);
      } catch {
        setLogsError(true);
      } finally {
        setLogsLoading(false);
      }
    },
    [officeId, dateFrom, dateTo]
  );

  useEffect(() => {
    if (showLogs) {
      setLogs([]);
      setLogsCursor(null);
      fetchLogs(null);
    }
  }, [showLogs, fetchLogs]);

  useEffect(() => { if (mode === "archive") setShowLogs(false); }, [mode]);

  useEffect(() => {
    if (!showLogs) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [showLogs]);

  const closeLogs = useCallback(() => {
    setShowLogs(false);
    logsBtnRef.current?.focus();
  }, []);

  const openInsights = useCallback(() => {
  setShowLogs(false);
  setShowInsights((v) => !v);
}, []);
const closeInsights = useCallback(() => {
  setShowInsights(false);
  insightsBtnRef.current?.focus();
}, []);


  const scopeLabel = `${offices.find((o) => o.id === officeId)?.name ?? "All offices"} · ${fmtDate(dateFrom)} – ${fmtDate(dateTo)}`;

  /* ---------- Table computations ---------- */

  const sqd18Rows = (stats?.sqd ?? []).filter((r) => r.dim !== "sqd0");
  const sqd18Sum = (key: (typeof SQD_COLUMNS)[number]["key"] | "total") =>
    sqd18Rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

  const services = stats?.services ?? [];
  const svcTotal = services.reduce((s, r) => s + Number(r.total_responses ?? 0), 0);
  const svcPcts = distributePct(services.map((r) => Number(r.total_responses ?? 0)));

  const unavailed = useMemo(() => {
    if (mode === "archive" || loading || !stats) return [];
    const norm = (s: string) => s.trim().toLowerCase();
    const availed = new Set((stats.services ?? []).map((r) => norm(r.service)));
    const scopeOffices = officeId ? offices.filter((o) => o.id === officeId) : offices;

    return scopeOffices
      .flatMap((o) =>
        (o.services ?? [])
          .filter((s) => s && !availed.has(norm(s)))
          .map((s) => ({ service: s, office: o.name }))
      )
      .sort((a, b) => a.office.localeCompare(b.office) || a.service.localeCompare(b.service));
  }, [mode, loading, stats, offices, officeId]);

  const rankingUnassigned =
    view === "ranking" && !loading && !rankingLoading && stats
      ? Math.max(0, stats.total_responses - ranking.reduce((s, r) => s + r.total_responses, 0))
      : 0;

  const cc1 = ccBreakdown(stats?.cc1 ?? [], "cc1");
  const cc2 = ccBreakdown(stats?.cc2 ?? [], "cc2");
  const cc3 = ccBreakdown(stats?.cc3 ?? [], "cc3");
  const bpPct = (bp: number) => fmtPct(bp / 100);
  const awareBp = (cc1.bp["1"] ?? 0) + (cc1.bp["2"] ?? 0) + (cc1.bp["3"] ?? 0);

  const ccItems: CCItem[] = [
    {
      label: "Awareness",
      value: cc1.total === 0 ? null : bpPct(awareBp),
      tooltipTitle: "How this is computed",
      lines: [
        { label: CC1_LABELS["1"], value: bpPct(cc1.bp["1"] ?? 0) },
        { label: CC1_LABELS["2"], value: bpPct(cc1.bp["2"] ?? 0) },
        { label: CC1_LABELS["3"], value: bpPct(cc1.bp["3"] ?? 0) },
      ],
      sum: { label: "Sum", value: bpPct(awareBp) },
    },
    {
      label: "Visibility",
      value: cc2.total === 0 ? null : bpPct(cc2.bp["1"] ?? 0),
      tooltipTitle: "How this is computed",
      lines: [{ label: CC2_LABELS["1"], value: bpPct(cc2.bp["1"] ?? 0) }],
    },
    {
      label: "Helpfulness",
      value: cc3.total === 0 ? null : bpPct(cc3.bp["1"] ?? 0),
      tooltipTitle: "How this is computed",
      lines: [{ label: CC3_LABELS["1"], value: bpPct(cc3.bp["1"] ?? 0) }],
    },
  ];

  if (scopeError) {
    return (
      <div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-800">
        {scopeError}
      </div>
    );
  }

  return (
    <div className={`relative transition-[padding] duration-300 ${showInsights && mode === "current" ? "xl:pr-[32rem]" : ""}`}>     
     <div className="space-y-6">
        <CSMHeader
          offices={offices}
          officeId={officeId}
          setOfficeId={setOfficeLocked}
          dateFrom={dateFrom}
          setDateFrom={setDateFrom}
          dateTo={dateTo}
          setDateTo={setDateTo}
          onExport={exportFile}
          onGenerateQr={handleGenerateQr}
          exporting={exporting}
          mode={mode}
          setMode={setMode}
          thisYear={thisYear}
          archiveYears={archiveYears}
          archiveYear={archiveYear}
          setArchiveYear={setArchiveYear}
          exportDisabled={exportDisabled}
          exportDisabledReason={exportDisabledReason}
            hideOffice={view === "ranking"}      // was: view === "ranking" || restricted
  lockOffice={restricted}
        />

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Couldn't load CSM data. Check your connection and try again.
          </div>
        )}

        {exportError && (
          <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{exportError}</span>
            <button type="button" onClick={() => setExportError(null)} className="shrink-0 font-medium underline underline-offset-2 hover:text-red-900">
              Dismiss
            </button>
          </div>
        )}

        {mode === "archive" && archiveYear !== null && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
            Read-only snapshot of {archiveYear}
            {archivedAt ? `, archived ${new Date(archivedAt).toLocaleDateString()}` : ""}.
          </div>
        )}

        {noArchive && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
            No archived data for this office in {archiveYear}.
          </div>
        )}

        {/* Stat cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <StatCard
            index={0}
            icon={Hash}
            tone="emerald"
            label="Total responses"
            value={loading ? null : (stats?.total_responses ?? 0).toLocaleString()}
            action={
              mode === "current" && (
                <button
                  ref={logsBtnRef}
                  type="button"
                  onClick={() => { setShowInsights(false); setShowLogs(true); }}
                  aria-label="View recent responses"
                  aria-haspopup="dialog"
                  title="View recent responses"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  <List className="h-4 w-4" />
                </button>
              )
            }
            footer={
              restricted ? undefined : (
                <button
                  type="button"
                  onClick={toggleRanking}
                  disabled={mode === "archive" || loading}
                  aria-pressed={view === "ranking"}
                  title={mode === "archive" ? "Office ranking isn't available for archived years yet" : undefined}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  {view === "ranking" ? (
                    <><LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" /> Back to Dashboard</>
                  ) : (
                    <><Trophy className="h-3.5 w-3.5" aria-hidden="true" /> View Office Ratings</>
                  )}
                </button>
              )
            }
          />

          <CCStatCard index={1} items={ccItems} loading={loading} />

          <StatCard
            index={2}
            icon={ClipboardCheck}
            tone="sky"
            label="Total overall score (SQD1-8)"
            value={loading ? null : fmtPct(stats?.sqd1_8_overall_score ?? null)}
            legend={SQD0_LEGEND}
            interpretation={loading ? null : interpret(stats?.sqd1_8_overall_score ?? null, SQD0_LEGEND)}
          />
        </div>

        {view === "ranking" && !restricted && (
          <RankingView
            rows={ranking}
            loading={rankingLoading}
            error={rankingError}
            unassigned={rankingUnassigned}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onSelectOffice={selectOfficeFromRanking}
          />
        )}

        {view === "dashboard" && (
          <>
            <Card title="Demographic Profile" icon={Users2}>
              <div className="flex flex-col divide-y divide-slate-100">
                <DemoTable
                  label="Age"
                  rows={(stats?.age ?? []).map((r) => [AGE_LABELS[r.bucket] ?? r.bucket, r.external, r.internal, r.total])}
                  loading={loading}
                />
                <DemoTable
                  label="Sex"
                  rows={(stats?.sex ?? []).map((r) => [titleCase(r.sex), r.external, r.internal, r.total])}
                  loading={loading}
                />
                <DemoTable
                  label="Customer type"
                  rows={(stats?.customer_type ?? []).map((r) => [titleCase(r.client_type), r.external, r.internal, r.total])}
                  loading={loading}
                />
              </div>
            </Card>

            <Card title="Citizen's Charter" icon={Eye}>
              <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
                <CCTable heading="CC1. Awareness" rows={stats?.cc1 ?? []} labels={CC1_LABELS} loading={loading} excluded={CC_EXCLUDED.cc1} />
                <CCTable heading="CC2. Visibility" rows={stats?.cc2 ?? []} labels={CC2_LABELS} loading={loading} excluded={CC_EXCLUDED.cc2} showExcludedNote={false} />
                <CCTable heading="CC3. Helpfulness" rows={stats?.cc3 ?? []} labels={CC3_LABELS} loading={loading} excluded={CC_EXCLUDED.cc3} showExcludedNote={false} />
              </div>
            </Card>

            <Card title="Service Quality Dimension 0" icon={ClipboardCheck}>
              <div className="-mx-6 overflow-x-auto px-6">
                <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pr-6 text-left text-xs font-semibold text-slate-500">DIMENSION</th>
                      {SQD_COLUMNS.map((c) => (
                        <th key={c.key} scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">{c.label}</th>
                      ))}
                      <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">TOTAL</th>
                      <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pl-3 text-right text-xs font-semibold text-slate-500">OVERALL (%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <SkeletonRows cols={9} rows={1} />
                    ) : !stats?.sqd?.find((r) => r.dim === "sqd0") ? (
                      <EmptyRow cols={9} label="No data yet" />
                    ) : (
                      (() => {
                        const r = stats.sqd.find((row) => row.dim === "sqd0")!;
                        return (
                          <tr className="bg-slate-50/70">
                            <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">{SQD_LABELS[r.dim] ?? r.dim}</td>
                            {SQD_COLUMNS.map((c) => (
                              <td key={c.key} className="border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600">{r[c.key] as number}</td>
                            ))}
                            <td className="border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700">{r.total}</td>
                            <td className="border-b border-slate-100 py-3 pl-3 text-right">
                              <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating)}`}>
                                {fmtPct(r.overall_rating)}
                              </span>
                            </td>
                          </tr>
                        );
                      })()
                    )}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title="Service Quality Dimensions 1-8" icon={ClipboardCheck}>
              <div className="-mx-6 overflow-x-auto px-6">
                <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr>
                      <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pr-6 text-left text-xs font-semibold text-slate-500">DIMENSION</th>
                      {SQD_COLUMNS.map((c) => (
                        <th key={c.key} scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">{c.label}</th>
                      ))}
                      <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">TOTAL</th>
                      <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pl-3 text-right text-xs font-semibold text-slate-500">OVERALL (%)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <SkeletonRows cols={9} rows={4} />
                    ) : sqd18Rows.length === 0 ? (
                      <EmptyRow cols={9} label="No SQD data yet" />
                    ) : (
                      sqd18Rows.map((r) => (
                        <tr key={r.dim} className="group hover:bg-slate-50">
                          <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">{SQD_LABELS[r.dim] ?? r.dim}</td>
                          {SQD_COLUMNS.map((c) => (
                            <td key={c.key} className="border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600">{r[c.key] as number}</td>
                          ))}
                          <td className="border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700">{r.total}</td>
                          <td className="border-b border-slate-100 py-3 pl-3 text-right">
                            <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating)}`}>
                              {fmtPct(r.overall_rating)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="border-t-2 border-slate-300 py-3 pr-6 font-semibold text-slate-900">TOTAL OVERALL SCORE</td>
                      {SQD_COLUMNS.map((c) => (
                        <td key={c.key} className="border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                          {loading ? null : sqd18Sum(c.key)}
                        </td>
                      ))}
                      <td className="border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {loading ? null : sqd18Sum("total")}
                      </td>
                      <td className="border-t-2 border-slate-300 py-3 pl-3 text-right">
                        {loading ? null : (
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(stats?.sqd1_8_overall_score ?? null)}`}>
                            {fmtPct2(stats?.sqd1_8_overall_score ?? null)}
                          </span>
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Card>

            <Card
              title="Services Availed"
              icon={ClipboardCheck}
              action={
                mode === "current" && (
                  <button
                    type="button"
                    onClick={() => setShowUnavailed((v) => !v)}
                    disabled={loading}
                    aria-expanded={showUnavailed}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                  >
                    {showUnavailed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                    {showUnavailed ? "Hide unavailed services" : "Show unavailed services"}
                    {!loading && (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                        {unavailed.length}
                      </span>
                    )}
                  </button>
                )
              }
            >
              <div className="-mx-6 overflow-x-auto px-6">
                <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
                  <colgroup>
                    <col /><col className="w-32" /><col className="w-32" /><col className="w-32" />
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col" className="border-b border-slate-200 py-2.5 pr-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Service</th>
                      <th scope="col" className="border-b border-slate-200 px-2 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">No. of Times Availed</th>
                      <th scope="col" className="border-b border-slate-200 px-2 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Overall (%)</th>
                      <th scope="col" className="border-b border-slate-200 py-2.5 pl-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Overall Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <SkeletonRows cols={4} rows={4} />
                    ) : services.length === 0 ? (
                      <EmptyRow cols={4} label="No service data yet" />
                    ) : (
                      services.map((r, i) => (
                        <tr key={r.service} className="hover:bg-slate-50">
                          <td className="border-b border-slate-100 py-2.5 pr-4 text-slate-900">{r.service}</td>
                          <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums text-slate-600">{r.total_responses}</td>
                          <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums text-slate-500">{svcPcts[i]}</td>
                          <td className="border-b border-slate-100 py-2.5 pl-2 text-right">
                            <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating ?? 0)}`}>
                              {fmtPct(r.overall_rating ?? 0)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td className="border-t-2 border-slate-300 py-2.5 pr-4 font-semibold text-slate-900">TOTAL</td>
                      <td className="border-t-2 border-slate-300 px-2 py-2.5 text-right font-semibold tabular-nums text-slate-900">{loading ? null : svcTotal}</td>
                      <td className="border-t-2 border-slate-300 px-2 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                        {loading ? null : svcTotal === 0 ? "0.00%" : "100.00%"}
                      </td>
                      <td className="border-t-2 border-slate-300 py-2.5 pl-2 text-right">
                        {loading ? null : (
                          <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(stats?.overall_satisfaction_pct ?? 0)}`}>
                            {fmtPct(stats?.overall_satisfaction_pct ?? 0)}
                          </span>
                        )}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {showUnavailed && mode === "current" && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4"
                >
                  <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Unavailed services ({unavailed.length})
                  </p>
                  {unavailed.length === 0 ? (
                    <p className="text-sm text-slate-400">Every listed service has at least one response.</p>
                  ) : (
                    <ul className="divide-y divide-slate-200/70">
                      {unavailed.map((u, i) => (
                        <li key={`${u.office}-${u.service}-${i}`} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                          <span className="text-slate-700">{u.service}</span>
                          {!officeId && <span className="shrink-0 text-xs text-slate-400">{u.office}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              )}
            </Card>
          </>
        )}
      </div>

      {typeof document !== "undefined" &&
        createPortal(
          <InsightsFab
            onOpen={openInsights}
            open={showInsights}
            disabled={mode === "archive"}
            disabledReason="Not available for archived years."
            buttonRef={insightsBtnRef}
          />,
          document.body
        )}

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {showLogs && mode === "current" && (
              <div key="logs-overlay" className="fixed inset-0 z-50">
                <motion.div
                  className="absolute inset-0 bg-slate-900/30"
                  onClick={closeLogs}
                  aria-hidden="true"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
                />
                <LogsPanel
                  rows={logs}
                  loading={logsLoading}
                  error={logsError}
                  hasMore={Boolean(logsCursor)}
                  showOffice={!officeId}
                  scopeLabel={scopeLabel}
                  onLoadMore={() => logsCursor && fetchLogs(logsCursor)}
                  onBack={closeLogs}
                />
                
              </div>
            )}

             {showInsights && mode === "current" && (
              <InsightsPanel
                key="insights"
                officeId={officeId}
                dateFrom={dateFrom}
                dateTo={dateTo}
                scopeLabel={scopeLabel}
                onClose={closeInsights}
              />
            )}
          </AnimatePresence>,
          document.body
        )}

      {showQr && <GenerateQr offices={offices} onClose={() => setShowQr(false)} />}
    </div>
  );
}