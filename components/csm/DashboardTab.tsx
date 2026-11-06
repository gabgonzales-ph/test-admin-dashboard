"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { CSMHeader } from "./ui/header";
import { LogsView } from "./ui/logs";
import { RankingView } from "./ui/OfficeRatings";

import { DashboardBanners } from "./dashboard/Banners";
import { StatCardsRow } from "./dashboard/StatCardsRow";
import { DemographicCard } from "./dashboard/DemographicTable";
import { CitizensCharterCard } from "./dashboard/CitizensCharterTable";
import { Sqd0Card, Sqd18Card } from "./dashboard/SqdTable";
import { ServicesCard } from "./dashboard/ServicesTable";
import { DashboardOverlays } from "./dashboard/Overlays";
import { FormPreviewModal } from "./ui/FormPreviewModal";
import { buildFabActions } from "./dashboard/fabActions";
import {
  useArchiveYears, useCsmScope, useCsmStats, useLogs, useOffices, useRanking,
} from "./dashboard/hooks";
import { useCsmExport } from "./dashboard/useExport";
import type { DashboardView } from "./dashboard/types";

import { fmtDate, getCurrentYear, type Mode } from "./shared";

export default function DashboardTab() {
  const thisYear = getCurrentYear();

  /* ---------- Filters and view state ---------- */

  const [officeId, setOfficeId] = useState<string>("");
  const [dateFrom, setDateFrom] = useState<string>(`${thisYear}-01-01`);
  const [dateTo, setDateTo] = useState<string>(`${thisYear}-12-31`);
  const [mode, setMode] = useState<Mode>("current");
  const [view, setView] = useState<DashboardView>("dashboard");
  const [showInsights, setShowInsights] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);

  /* ---------- Data ---------- */

  const { scope, scopeError, restricted } = useCsmScope();
  const offices = useOffices();
  const { archiveYears, archiveYear, setArchiveYear } = useArchiveYears();
  const { stats, loading, error, noArchive } = useCsmStats({
    scope, mode, archiveYear, officeId, dateFrom, dateTo,
  });

  const showLogs = view === "logs";
  const { ranking, rankingLoading, rankingError } = useRanking({
    enabled: !restricted && view === "ranking" && mode === "current",
    dateFrom,
    dateTo,
  });
  const logs = useLogs({ active: showLogs, officeId, dateFrom, dateTo });

  const { exporting, exportError, dismissExportError, exportFile, generateQr } = useCsmExport({
    officeId, dateFrom, dateTo, mode, archiveYear, noArchive, restricted, scope,
    openQrModal: () => setShowQr(true),
  });

  /* ---------- Scope, mode and view rules ---------- */

  // Restricted users are locked to their own office.
  useEffect(() => {
    if (scope?.restricted && scope.office_id) setOfficeId(scope.office_id);
  }, [scope]);

  useEffect(() => { if (mode === "archive") setView("dashboard"); }, [mode]);
  useEffect(() => { if (mode === "archive") setShowInsights(false); }, [mode]);
  useEffect(() => { if (restricted) setView((v) => (v === "ranking" ? "dashboard" : v)); }, [restricted]);

  const setOfficeLocked = useCallback(
    (id: string) => { if (!restricted) setOfficeId(id); },
    [restricted],
  );

  const toggleLogs = useCallback(() => {
    setView((v) => (v === "logs" ? "dashboard" : "logs"));
  }, []);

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

  const openInsights = useCallback(() => setShowInsights((v) => !v), []);
  const closeInsights = useCallback(() => {
    setShowInsights(false);
    fabRef.current?.focus();
  }, []);

  /* ---------- Derived values ---------- */

  const exportDisabled = mode === "archive" && (loading || noArchive || archiveYear === null);
  const exportDisabledReason =
    mode !== "archive" ? undefined
    : archiveYear === null ? "No archives yet"
    : noArchive ? "No archived data for this office"
    : undefined;

  const archivedAt = archiveYears.find((y) => y.year === archiveYear)?.archived_at;

  const scopeLabel = `${offices.find((o) => o.id === officeId)?.name ?? "All offices"} · ${fmtDate(dateFrom)} – ${fmtDate(dateTo)}`;

  const rankingUnassigned =
    view === "ranking" && !loading && !rankingLoading && stats
      ? Math.max(0, stats.total_responses - ranking.reduce((s, r) => s + r.total_responses, 0))
      : 0;

  const fabActions = buildFabActions({
    mode, restricted, view, loading, exporting,
    onInsights: openInsights,
    onToggleRanking: toggleRanking,
    onToggleLogs: toggleLogs,
    onQr: generateQr,
    onDownloadForm: () => setShowForm(true),
  });

  /* ---------- Render ---------- */

  if (scopeError) {
    return (
      <div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-800">
        {scopeError}
      </div>
    );
  }

  return (
    <div className="relative">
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
          exporting={exporting}
          mode={mode}
          setMode={setMode}
          thisYear={thisYear}
          archiveYears={archiveYears}
          archiveYear={archiveYear}
          setArchiveYear={setArchiveYear}
          exportDisabled={exportDisabled}
          exportDisabledReason={exportDisabledReason}
          hideOffice={view === "ranking"}
          lockOffice={restricted}
        />

        <DashboardBanners
          error={error}
          exportError={exportError}
          onDismissExportError={dismissExportError}
          mode={mode}
          archiveYear={archiveYear}
          archivedAt={archivedAt}
          noArchive={noArchive}
        />

        <StatCardsRow stats={stats} loading={loading} />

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

        {view === "logs" && (
          <LogsView
            rows={logs.logs}
            loading={logs.loading}
            error={logs.error}
            hasMore={logs.hasMore}
            showOffice={!officeId}
            dateFrom={dateFrom}
            dateTo={dateTo}
            onLoadMore={logs.loadMore}
          />
        )}

        {view === "dashboard" && (
          <>
            <DemographicCard stats={stats} loading={loading} />
            <CitizensCharterCard stats={stats} loading={loading} />
            <Sqd0Card stats={stats} loading={loading} />
            <Sqd18Card stats={stats} loading={loading} />
            <ServicesCard
              stats={stats}
              loading={loading}
              mode={mode}
              officeId={officeId}
              offices={offices}
            />
          </>
        )}
      </div>

      <DashboardOverlays
        fabActions={fabActions}
        fabRef={fabRef}
        showInsights={showInsights}
        mode={mode}
        officeId={officeId}
        dateFrom={dateFrom}
        dateTo={dateTo}
        scopeLabel={scopeLabel}
        onCloseInsights={closeInsights}
        showQr={showQr}
        offices={offices}
        onCloseQr={() => setShowQr(false)}
      />

            <FormPreviewModal
        open={showForm}
        officeId={officeId}
        offices={offices}
         restricted={restricted}
        onClose={() => {
          setShowForm(false);
          fabRef.current?.focus(); // the menu item that opened it no longer exists, so return focus to the cog
        }}
      />
    </div>
  );
}