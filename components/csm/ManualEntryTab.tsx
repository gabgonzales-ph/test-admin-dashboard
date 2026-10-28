"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { EntryForm } from "./manual-entry/entryform";
import { EntryLogs } from "./manual-entry/entrylogs";

const currentYearManila = () =>
  Number(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date()));

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type Summary = { office_name: string; services: string[]; total: number };

export default function ManualEntryTab() {
  const year = currentYearManila();
  const [period, setPeriod] = useState<string>("all"); // "all" or "01".."12"
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const reqId = useRef(0);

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

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/csm-response/written/summary?date_from=${dateFrom}&date_to=${dateTo}`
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
  }, [dateFrom, dateTo]);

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
    <div className="space-y-6 pt-4">
      <div>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Manual Entry</h2>
        <p className="mt-1 text-md text-slate-500">
          Encode written responses{summary ? ` for ${summary.office_name}` : ""}.
        </p>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <EntryForm services={summary?.services ?? []} onSaved={onSaved} />

        <div className="space-y-4 xl:sticky xl:top-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Total Written Responses</p>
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
    </div>
  );
}