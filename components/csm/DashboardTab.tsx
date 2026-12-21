"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { CSMHeader, type RangeChange } from "./ui/header";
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
  useCsmScope, useCsmStats, useLogs, useOffices, useRanking, useYears,
} from "./dashboard/hooks";
import { useCsmExport } from "./dashboard/useExport";
import type { DashboardView } from "./dashboard/types";

import { fmtDate, getCurrentYear } from "./shared";

export default function DashboardTab({
  initialTarget,
  active = true,
}: {
  // False while the tab is hidden (CSMSection keeps it mounted), so its floating menu is not shown.
  active?: boolean;
  // Set when the user came from the Manual Entry Actions Menu. Read once on mount.
  initialTarget?: "insights" | "ranking" | "logs";
}) {
  const thisYear = getCurrentYear();

  /* ---------- Filters and view state ---------- */

  const [officeId, setOfficeId] = useState<string>("");
  const [year, setYear] = useState<number>(thisYear);
  const [dateFrom, setDateFrom] = useState<string>(`${thisYear}-01-01`);
  const [dateTo, setDateTo] = useState<string>(`${thisYear}-12-31`);
  const [view, setView] = useState<DashboardView>(
    initialTarget === "logs" ? "logs" : initialTarget === "ranking" ? "ranking" : "dashboard",
  );
  const [showInsights, setShowInsights] = useState(initialTarget === "insights");
  const [showQr, setShowQr] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);

  // Every year is read from the live records. Only Insights is limited to the current year.
  const isPastYear = year !== thisYear;

  // The date picker commits the year and the dates together, so they update in one render.
  const changeRange = useCallback(({ year: y, from, to }: RangeChange) => {
    setYear(y);
    setDateFrom(from);
    setDateTo(to);
  }, []);

  /* ---------- Data ---------- */

  const { scope, scopeError, restricted } = useCsmScope();
  const offices = useOffices();
  const years = useYears(thisYear);
  const { stats, loading, error } = useCsmStats({ scope, officeId, dateFrom, dateTo });

  const showLogs = view === "logs";
  const { ranking, rankingLoading, rankingError } = useRanking({
    enabled: !restricted && view === "ranking",
    dateFrom,
    dateTo,
  });
  const logs = useLogs({ active: showLogs, officeId, dateFrom, dateTo });

  const { exporting, exportError, dismissExportError, exportFile, generateQr } = useCsmExport({
    officeId, dateFrom, dateTo, restricted, scope,
    openQrModal: () => setShowQr(true),
  });

  /* ---------- Scope, year and view rules ---------- */

  // Restricted users are locked to their own office.
  useEffect(() => {
    if (scope?.restricted && scope.office_id) setOfficeId(scope.office_id);
  }, [scope]);

  // Insights covers the current year only.
  useEffect(() => { if (isPastYear) setShowInsights(false); }, [isPastYear]);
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

  const scopeLabel = `${offices.find((o) => o.id === officeId)?.name ?? "All offices"} · ${fmtDate(dateFrom)} – ${fmtDate(dateTo)}`;

  const rankingUnassigned =
    view === "ranking" && !loading && !rankingLoading && stats
      ? Math.max(0, stats.total_responses - ranking.reduce((s, r) => s + r.total_responses, 0))
      : 0;

  const fabActions = buildFabActions({
    pastYear: isPastYear, restricted, view, loading, exporting,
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

  // Wait for the access scope so the office field never renders with the wrong value.
  if (!scope) {
    return <div className="p-6 text-sm text-slate-500">Loading…</div>;
  }

  return (
    <div className="relative">
      <div className="space-y-6">
        <CSMHeader
          offices={offices}
          officeId={restricted ? scope.office_id ?? "" : officeId}
          setOfficeId={setOfficeLocked}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onRangeChange={changeRange}
          onExport={exportFile}
          exporting={exporting}
          thisYear={thisYear}
          year={year}
          years={years}
          exportDisabled={false}
          hideOffice={view === "ranking"}
          lockOffice={restricted}
        />

        <DashboardBanners
          error={error}
          exportError={exportError}
          onDismissExportError={dismissExportError}
        />

        {isPastYear && (
          <p role="status" className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
            Showing {year} from the live records. Figures can change if late written entries dated {year} are
            encoded. Insights covers the current year only.
          </p>
        )}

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
              pastYear={isPastYear}
              officeId={officeId}
              offices={offices}
            />
          </>
        )}
      </div>

      <DashboardOverlays
        fabActions={fabActions}
        fabRef={fabRef}
        fabVisible={active}
        showInsights={showInsights}
        pastYear={isPastYear}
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