"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Download, Search, X } from "lucide-react";
import type { ArchiveYear, Mode, Office } from "./shared";

/* ---------- Header: title, year/archives toggle and filters ---------- */

export type FilterBarProps = {
  offices: Office[];
  officeId: string;
  setOfficeId: (v: string) => void;
  dateFrom: string;
  setDateFrom: (v: string) => void;
  dateTo: string;
  setDateTo: (v: string) => void;
  onExport: () => void;
  exporting: boolean;
  mode: Mode;
  thisYear: number;
  archiveYears: ArchiveYear[];
  archiveYear: number | null;
  setArchiveYear: (v: number) => void;
  exportDisabled: boolean;
  exportDisabledReason?: string;
};

export function CSMHeader({
  setMode,
  ...filter
}: FilterBarProps & { setMode: (m: Mode) => void }) {
  const { mode, thisYear, archiveYears } = filter;

  return (
    <div className="flex flex-col gap-4 pt-6 lg:flex-row lg:items-start lg:justify-between">
      <div>
        <h2 className="text-3xl font-semibold tracking-tight text-slate-900">
          Client Satisfaction Measurement
        </h2>
        <p className="mt-1 text-md text-slate-500">CSM Response Data Analytics</p>

        <div className="mt-3 inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm">
          <button
            type="button"
            onClick={() => setMode("current")}
            className={`rounded-md px-3 py-1 font-medium ${
              mode === "current" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            {thisYear}
          </button>
          <button
            type="button"
            disabled={archiveYears.length === 0}
            title={archiveYears.length === 0 ? "No archives yet" : undefined}
            onClick={() => setMode("archive")}
            className={`rounded-md px-3 py-1 font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
              mode === "archive" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            Archives
          </button>
        </div>
      </div>

      <FilterBar {...filter} />
    </div>
  );
}

/* ---------- Filter bar ---------- */

export function FilterBar({
  offices, officeId, setOfficeId, dateFrom, setDateFrom, dateTo, setDateTo, onExport, exporting,
  mode, thisYear, archiveYears, archiveYear, setArchiveYear, exportDisabled, exportDisabledReason,
}: FilterBarProps) {
  const officeLabelId = useId();
  const fromLabelId = useId();
  const toLabelId = useId();

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex flex-col gap-1">
        <label id={officeLabelId} className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
          Office
        </label>
        <OfficeCombobox
          labelId={officeLabelId}
          offices={offices}
          officeId={officeId}
          setOfficeId={setOfficeId}
        />
      </div>

      {mode === "archive" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="csm-archive-year" className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Archived year
          </label>
          <select
            id="csm-archive-year"
            value={archiveYear ?? ""}
            onChange={(e) => setArchiveYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            {archiveYears.map((y) => (
              <option key={y.year} value={y.year}>
                {y.year}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <label id={fromLabelId} htmlFor="csm-date-from" className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              From
            </label>
            <input
              id="csm-date-from"
              aria-labelledby={fromLabelId}
              type="date"
              value={dateFrom}
              min={`${thisYear}-01-01`}
              max={`${thisYear}-12-31`}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label id={toLabelId} htmlFor="csm-date-to" className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              To
            </label>
            <input
              id="csm-date-to"
              aria-labelledby={toLabelId}
              type="date"
              value={dateTo}
              min={`${thisYear}-01-01`}
              max={`${thisYear}-12-31`}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>
        </>
      )}

      <button
        type="button"
        onClick={onExport}
        disabled={exporting || exportDisabled}
        title={exportDisabledReason}
        className="mt-5 flex items-center gap-1.5 self-center rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
      >
        <Download className="h-3.5 w-3.5" />
        {exporting ? "Generating…" : "Export CSV"}
      </button>
    </div>
  );
}

/* ---------- Office autocomplete combobox ---------- */

function highlightMatch(name: string, query: string) {
  if (!query) return name;
  const idx = name.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return name;
  return (
    <>
      {name.slice(0, idx)}
      <mark className="rounded-sm bg-emerald-100 text-emerald-900">
        {name.slice(idx, idx + query.length)}
      </mark>
      {name.slice(idx + query.length)}
    </>
  );
}

function OfficeCombobox({
  labelId, offices, officeId, setOfficeId,
}: {
  labelId: string;
  offices: Office[];
  officeId: string;
  setOfficeId: (v: string) => void;
}) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOffice = useMemo(
    () => offices.find((o) => o.id === officeId) ?? null,
    [offices, officeId]
  );

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Keep the visible text in sync with the selected office whenever it
  // changes externally (e.g. reset filters) and the dropdown isn't open.
  useEffect(() => {
    if (!open) setQuery(selectedOffice?.name ?? "");
  }, [selectedOffice, open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return offices;
    // Predictive ranking: names starting with the query surface before names
    // that merely contain it elsewhere.
    return [...offices]
      .filter((o) => o.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      });
  }, [offices, query]);

  // options[0] is always the synthetic "All offices" entry.
  const optionCount = results.length + 1;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(selectedOffice?.name ?? "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, selectedOffice]);

  const choose = (id: string, name: string) => {
    setOfficeId(id);
    setQuery(name);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      setActiveIndex(0);
      e.preventDefault();
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % optionCount);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? optionCount - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex === 0) {
        choose("", "");
      } else if (activeIndex > 0) {
        const office = results[activeIndex - 1];
        if (office) choose(office.id, office.name);
      } else if (results.length > 0) {
        // No option highlighted yet (user just typed and hit Enter) — pick
        // the closest match, i.e. the top-ranked result.
        choose(results[0].id, results[0].name);
      } else if (query.trim() === "") {
        choose("", "");
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      setQuery(selectedOffice?.name ?? "");
    }
  };

  return (
    <div ref={containerRef} className="relative w-80">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          id={inputId}
          aria-labelledby={labelId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          type="text"
          placeholder="All offices"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full cursor-text rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        />
        {(query || officeId) && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => choose("", "")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Clear office selection"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg"
        >
          <li
            role="option"
            aria-selected={officeId === ""}
            onMouseDown={(e) => { e.preventDefault(); choose("", ""); }}
            onMouseEnter={() => setActiveIndex(0)}
            className={`flex cursor-pointer items-center justify-between px-3 py-1.5 ${
              activeIndex === 0 ? "bg-emerald-50 text-emerald-700" : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            All offices
            {officeId === "" && <Check className="h-3.5 w-3.5 text-emerald-600" />}
          </li>

          {results.length === 0 ? (
            <li className="px-3 py-2 text-slate-400">No offices match &ldquo;{query}&rdquo;</li>
          ) : (
            results.map((o, i) => {
              const idx = i + 1;
              return (
                <li
                  key={o.id}
                  role="option"
                  aria-selected={officeId === o.id}
                  onMouseDown={(e) => { e.preventDefault(); choose(o.id, o.name); }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 ${
                    activeIndex === idx ? "bg-emerald-50 text-emerald-700" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="truncate">{highlightMatch(o.name, query)}</span>
                  {officeId === o.id && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
