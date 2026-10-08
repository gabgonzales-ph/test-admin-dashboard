"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ClipboardCheck, Eye, EyeOff, List, Users2 } from "lucide-react";

import { CSMHeader, type ExportFormat } from "./csm/header";
import { StatCard, CCStatCard } from "./csm/statcards";
import { Card, DemoTable, CCTable, SkeletonRows, EmptyRow } from "./csm/tables";
import { LogsPanel } from "./csm/logs";
import {
  AGE_LABELS,
  CC1_LABELS,
  CC2_LABELS,
  CC3_LABELS,
  CC_EXCLUDED,
  SQD0_LEGEND,
  SQD_COLUMNS,
  SQD_LABELS,
  ccBreakdown,
  distributePct,
  fmtDate,
  fmtPct,
  fmtPct2,
  getCurrentYear,
  interpret,
  ratingTone,
  titleCase,
  type ArchiveYear,
  type CCItem,
  type CSMStats,
  type LogCursor,
  type LogRowData,
  type Mode,
  type Office,
} from "./csm/shared";

export default function CSMSection() {
  const thisYear = getCurrentYear();

  const [offices, setOffices] = useState<Office[]>([]);
  const [officeId, setOfficeId] = useState<string>("");
  // The live view always covers the current calendar year (Jan 1 - Dec 31).
  const [dateFrom, setDateFrom] = useState<string>(`${thisYear}-01-01`);
  const [dateTo, setDateTo] = useState<string>(`${thisYear}-12-31`);
  const [stats, setStats] = useState<CSMStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Archives
  const [mode, setMode] = useState<Mode>("current");
  const [archiveYears, setArchiveYears] = useState<ArchiveYear[]>([]);
  const [archiveYear, setArchiveYear] = useState<number | null>(null);
  const [noArchive, setNoArchive] = useState(false);

  // Services table
  const [showUnavailed, setShowUnavailed] = useState(false);

  // Recent responses log
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState<LogRowData[]>([]);
  const [logsCursor, setLogsCursor] = useState<LogCursor | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logsError, setLogsError] = useState(false);
  const logsBtnRef = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();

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

  const fetchStats = useCallback(async () => {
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
  }, [mode, archiveYear, officeId, dateFrom, dateTo]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Export works for a single office or for all offices (no office_id sent),
  // for both the live year and archived years, as CSV or the Excel template.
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
        // Surface the server's message (e.g. template unavailable) when present.
        let message = `Couldn't generate the ${kind}. Please try again.`;
        try {
          const body = await res.json();
          // Accepts { error: { message } }, { message } or { error: "..." }.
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
      link.download =
        match?.[1] ?? (format === "excel" ? "CSM_Tally_Sheet.xlsx" : "CSM_Tally_Sheet.csv");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      setExportError(
        err instanceof Error && err.message
          ? err.message
          : `Couldn't generate the ${kind}. Please try again.`
      );
    } finally {
      setExporting(false);
    }
  }, [officeId, dateFrom, dateTo, exporting, mode, archiveYear, noArchive]);

  const exportDisabled =
    mode === "archive" && (loading || noArchive || archiveYear === null);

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

  // Load once when the sidebar opens. The filters are covered by the backdrop
  // while it is open, so they can't change underneath it.
  useEffect(() => {
    if (showLogs) {
      setLogs([]);
      setLogsCursor(null);
      fetchLogs(null);
    }
  }, [showLogs, fetchLogs]);

  // The log reads raw responses, so it is only available on the live year.
  useEffect(() => {
    if (mode === "archive") setShowLogs(false);
  }, [mode]);

  // Prevent the page behind the sidebar from scrolling while it is open.
  useEffect(() => {
    if (!showLogs) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [showLogs]);

  const closeLogs = useCallback(() => {
    setShowLogs(false);
    logsBtnRef.current?.focus();
  }, []);

  const scopeLabel = `${offices.find((o) => o.id === officeId)?.name ?? "All offices"} · ${fmtDate(dateFrom)} – ${fmtDate(dateTo)}`;

  /* ---------- Table computations ---------- */

  /* SQD1-8 table */
  const sqd18Rows = (stats?.sqd ?? []).filter((r) => r.dim !== "sqd0");
  const sqd18Sum = (key: (typeof SQD_COLUMNS)[number]["key"] | "total") =>
    sqd18Rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

  /* Services table */
  const services = stats?.services ?? [];
  const svcTotal = services.reduce((s, r) => s + Number(r.total_responses ?? 0), 0);
  const svcPcts = distributePct(services.map((r) => Number(r.total_responses ?? 0)));

  /* Unavailed services: listed for an office, but no responses in this scope */
  const unavailed = useMemo(() => {
    if (mode === "archive" || loading || !stats) return [];
    const norm = (s: string) => s.trim().toLowerCase();
    const availed = new Set((stats.services ?? []).map((r) => norm(r.service)));
    const scope = officeId ? offices.filter((o) => o.id === officeId) : offices;

    return scope
      .flatMap((o) =>
        (o.services ?? [])
          .filter((s) => s && !availed.has(norm(s)))
          .map((s) => ({ service: s, office: o.name }))
      )
      .sort((a, b) => a.office.localeCompare(b.office) || a.service.localeCompare(b.service));
  }, [mode, loading, stats, offices, officeId]);

  /* CC results card: eligible answers only; N/A and no-answer are excluded */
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

  return (
    <div className="relative">
      <div className="space-y-6">
        {/* Header + filters */}
        <CSMHeader
          offices={offices}
          officeId={officeId}
          setOfficeId={setOfficeId}
          dateFrom={dateFrom}
          setDateFrom={setDateFrom}
          dateTo={dateTo}
          setDateTo={setDateTo}
          onExport={exportFile}
          exporting={exporting}
          mode={mode}
          setMode={setMode}
          thisYear={thisYear}
          archiveYears={archiveYears}
          archiveYear={archiveYear}
          setArchiveYear={setArchiveYear}
          exportDisabled={exportDisabled}
          exportDisabledReason={exportDisabledReason}
        />

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Couldn't load CSM data. Check your connection and try again.
          </div>
        )}

        {exportError && (
          <div
            role="alert"
            className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{exportError}</span>
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="shrink-0 font-medium underline underline-offset-2 hover:text-red-900"
            >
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
            icon={ClipboardCheck}
            tone="emerald"
            label="Total responses"
            value={loading ? null : (stats?.total_responses ?? 0).toLocaleString()}
            action={
              mode === "current" && (
                <button
                  ref={logsBtnRef}
                  type="button"
                  onClick={() => setShowLogs(true)}
                  aria-label="View recent responses"
                  aria-haspopup="dialog"
                  title="View recent responses"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  <List className="h-4 w-4" />
                </button>
              )
            }
          />

          {/* Temporarily hidden. Re-add ThumbsUp to the lucide-react import to restore.
          <StatCard
            index={1}
            icon={ThumbsUp}
            tone="amber"
            label="Overall Satisfaction (SQD0)"
            value={loading ? null : fmtPct(stats?.overall_satisfaction_pct ?? null)}
            legend={SQD0_LEGEND}
            interpretation={loading ? null : interpret(stats?.overall_satisfaction_pct ?? null, SQD0_LEGEND)}
          /> */}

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

        {/* Demographic profile */}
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

        {/* Citizen's Charter awareness */}
        <Card title="Citizen's Charter" icon={Eye}>
          <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
            <CCTable heading="CC1. Awareness" rows={stats?.cc1 ?? []} labels={CC1_LABELS} loading={loading} excluded={CC_EXCLUDED.cc1} />
            <CCTable heading="CC2. Visibility" rows={stats?.cc2 ?? []} labels={CC2_LABELS} loading={loading} excluded={CC_EXCLUDED.cc2} />
            <CCTable heading="CC3. Helpfulness" rows={stats?.cc3 ?? []} labels={CC3_LABELS} loading={loading} excluded={CC_EXCLUDED.cc3} />
          </div>
        </Card>

        {/* Overall Satisfaction (SQD0) */}
        <Card title="Service Quality Dimension 0" icon={ClipboardCheck}>
          <div className="-mx-6 overflow-x-auto px-6">
            <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pr-6 text-left text-xs font-semibold text-slate-500">
                    DIMENSION
                  </th>
                  {SQD_COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500"
                    >
                      {c.label}
                    </th>
                  ))}
                  <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">
                    TOTAL
                  </th>
                  <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pl-3 text-right text-xs font-semibold text-slate-500">
                    OVERALL (%)
                  </th>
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
                        <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">
                          {SQD_LABELS[r.dim] ?? r.dim}
                        </td>
                        {SQD_COLUMNS.map((c) => (
                          <td key={c.key} className="border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600">
                            {r[c.key] as number}
                          </td>
                        ))}
                        <td className="border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700">
                          {r.total}
                        </td>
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

        {/* SQD1-8 */}
        <Card title="Service Quality Dimensions 1-8" icon={ClipboardCheck}>
          <div className="-mx-6 overflow-x-auto px-6">
            <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pr-6 text-left text-xs font-semibold text-slate-500">
                    DIMENSION
                  </th>
                  {SQD_COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500"
                    >
                      {c.label}
                    </th>
                  ))}
                  <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">
                    TOTAL
                  </th>
                  <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pl-3 text-right text-xs font-semibold text-slate-500">
                    OVERALL (%)
                  </th>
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
                      <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">
                        {SQD_LABELS[r.dim] ?? r.dim}
                      </td>
                      {SQD_COLUMNS.map((c) => (
                        <td key={c.key} className="border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600">
                          {r[c.key] as number}
                        </td>
                      ))}
                      <td className="border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700">
                        {r.total}
                      </td>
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
                  <td className="border-t-2 border-slate-300 py-3 pr-6 font-semibold text-slate-900">
                    TOTAL OVERALL SCORE
                  </td>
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

        {/* Services table */}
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
                <col />
                <col className="w-32" />
                <col className="w-32" />
                <col className="w-32" />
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
                  <td className="border-t-2 border-slate-300 px-2 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                    {loading ? null : svcTotal}
                  </td>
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
      </div>

      {/* Recent responses sidebar. Rendered in a portal on document.body so no
          transformed or overflow-clipped ancestor can break its fixed,
          full-viewport positioning. The panel itself is the right-side drawer. */}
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
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}