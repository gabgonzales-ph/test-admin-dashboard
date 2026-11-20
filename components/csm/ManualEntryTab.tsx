"use client";

import { useCallback, useEffect, useRef, useState } from "react";
// import { useMemo } from "react";            // period picker (disabled for now)
// import { Loader2 } from "lucide-react";     // counter spinner (disabled for now)
import { EntryForm, LangToggle } from "./manual-entry/entryform";
import { CONTENT } from "./manual-entry/content";
import { useEntryLang } from "./manual-entry/useEntryLang";
// import { EntryLogs } from "./manual-entry/entrylogs"; // Written Response Logs (disabled for now)

// Actions Menu (same floating menu as the Dashboard tab)
import { DashboardOverlays } from "./dashboard/Overlays";
import { FormPreviewModal } from "./ui/FormPreviewModal";
import { buildFabActions } from "./dashboard/fabActions";
import { useCsmScope, useOffices } from "./dashboard/hooks";
import { useCsmExport } from "./dashboard/useExport";

/* Period picker / counter helpers (disabled for now)
const currentYearManila = () =>
  Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date()));

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
*/

type Summary = { office_name: string; services: string[]; total: number };

// What the Dashboard tab should open when an action is chosen from here.
export type DashboardTarget = "insights" | "ranking" | "logs";

type Props = {
  // Switches CSMSection to the Dashboard tab and opens the chosen view.
  onOpenDashboard?: (target: DashboardTarget) => void;
  // False while the tab is hidden (CSMSection keeps it mounted), so its floating menu is not shown.
  active?: boolean;
};

const currentYearManila = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date());

export default function ManualEntryTab({ onOpenDashboard, active = true }: Props) {
  // const [period, setPeriod] = useState<string>("all"); // "all" or "01".."12"
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const reqId = useRef(0);
  // The language toggle lives in the header row, so the language state is held here and passed to the form.
  const [lang, setLang] = useEntryLang();

  /* ---------- Actions Menu ---------- */

  const year = currentYearManila();
  const { scope, restricted } = useCsmScope();
  const offices = useOffices();
  const [showQr, setShowQr] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const fabRef = useRef<HTMLButtonElement>(null);

  // Manual Entry files everything under the user's own office.
  const officeId = scope?.office_id ?? "";

  const { exporting, generateQr } = useCsmExport({
    officeId,
    dateFrom: `${year}-01-01`,
    dateTo: `${year}-12-31`,
    restricted,
    scope,
    openQrModal: () => setShowQr(true),
  });

  // Same list as the Dashboard tab. Insights, Office Ratings and Response Logs
  // switch to the Dashboard tab and open that view there.
  const fabActions = buildFabActions({
    pastYear: false,
    restricted,
    view: "dashboard",
    loading: false,
    exporting,
    onInsights: () => onOpenDashboard?.("insights"),
    onToggleRanking: () => onOpenDashboard?.("ranking"),
    onToggleLogs: () => onOpenDashboard?.("logs"),
    onQr: generateQr,
    onDownloadForm: () => setShowForm(true),
  });

  /* Date range for the period picker (disabled for now)
  const { dateFrom, dateTo, label } = useMemo(() => {
    if (period === "all") {
      return { dateFrom: `${year}-01-01`, dateTo: `${year}-12-31`, label: String(year) };
    }
    const m = Number(period);
    const last = new Date(year, m, 0).getDate();
    return {
      dateFrom: `${year}-${period}-01`,
      dateTo: `${year}-${period}-${String(last).padStart(2, "0")}`,
      label: `${MONTHS[m - 1]} ${year}`,
    };
  }, [period, year]);
  */

  // The summary route is still needed for the office name and services list.
  // The date range is not used for display now, so the whole current year is sent.
  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const y = currentYearManila();
      const res = await fetch(
        `/api/csm-response/written/summary?date_from=${y}-01-01&date_to=${y}-12-31`
      );
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error?.message ?? json?.message ?? "Couldn't load Manual Entry.");
      if (id !== reqId.current) return;
      setSummary(json.data);
      setError(null);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : "Couldn't load Manual Entry.");
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  const onSaved = useCallback(() => setRefreshKey((k) => k + 1), []);

  // Blocking errors (for example no office assigned) replace the whole tab.
  if (error && !summary) {
    return (
      <div role="alert" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-6 text-center text-sm text-amber-800">
        {error}
      </div>
    );
  }

  return (
    <div className="relative space-y-6 pt-6 max-sm:pt-2">
      {/* Same header text format as the Dashboard tab (CSMHeader). Phones: title only, with the
          emerald accent bar. sm and up: title and subtitle, scaled with width below lg.
          The language toggle sits in the same row, at the right. */}
      <div className="flex items-center justify-between gap-3 sm:items-start">
        <div className="min-w-0 flex-1">
          <div className="flex min-h-11 items-center gap-2.5 sm:hidden">
            <span className="h-8 w-1 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
            <h2 className="text-xl font-semibold leading-[1.15] tracking-tight text-slate-900">Manual Entry</h2>
          </div>
          <div className="hidden sm:block max-lg:[container-type:inline-size]">
            <h2 className="whitespace-nowrap text-[min(1.875rem,5.8cqw)] font-semibold tracking-tight text-slate-900 lg:text-3xl">
              Manual Entry
            </h2>
            <p className="mt-1 text-md text-slate-500">
              Encode on-site responses{summary ? ` for ${summary.office_name}` : ""}.
            </p>
          </div>
        </div>
        <div className="shrink-0">
          <LangToggle lang={lang} onChange={setLang} label={CONTENT[lang].languageLabel} hideLabelOnPhones />
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Form now takes the whole tab. */}
      <EntryForm services={summary?.services ?? []} onSaved={onSaved} lang={lang} onLangChange={setLang} />

      {/* Actions Menu (floating cog). Insights is shown on the Dashboard tab, so it stays closed here. */}
      <DashboardOverlays
        fabActions={fabActions}
        fabRef={fabRef}
        fabVisible={active}
        showInsights={false}
        pastYear={false}
        officeId={officeId}
        dateFrom={`${year}-01-01`}
        dateTo={`${year}-12-31`}
        scopeLabel={summary?.office_name ?? ""}
        onCloseInsights={() => {}}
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

      {/* Counter, period picker and Written Response Logs (disabled for now)
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <EntryForm services={summary?.services ?? []} onSaved={onSaved} />

        <div className="space-y-4 xl:sticky xl:top-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total Encoded Responses</p>
                {loading && !summary ? (
                  <div className="mt-2 h-9 w-20 animate-pulse rounded-md bg-slate-100" />
                ) : (
                  <p className="mt-1 flex items-center gap-2 text-4xl font-semibold tabular-nums text-slate-900">
                    {(summary?.total ?? 0).toLocaleString()}
                    {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-300" aria-label="Updating" />}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="entry-period" className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                  Period
                </label>
                <select
                  id="entry-period"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                >
                  <option value="all">Whole year</option>
                  {MONTHS.map((name, i) => (
                    <option key={name} value={String(i + 1).padStart(2, "0")}>{name}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <EntryLogs dateFrom={dateFrom} dateTo={dateTo} refreshKey={refreshKey} />
        </div>
      </div>
      */}
    </div>
  );
}