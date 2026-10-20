"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileText,
  Lock,
  QrCode,
  Search,
  X,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import type { ArchiveYear, Mode, Office } from "../shared";

/* ---------- Header: title, year/archives toggle and filters ---------- */

export type ExportFormat = "csv" | "excel";
type MenuAction = ExportFormat | "qr";

export type FilterBarProps = {
  offices: Office[];
  officeId: string;
  setOfficeId: (v: string) => void;
  dateFrom: string;
  setDateFrom: (v: string) => void;
  dateTo: string;
  setDateTo: (v: string) => void;
  onExport: (format: ExportFormat) => void;
  onGenerateQr: () => void;
  exporting: boolean;
  mode: Mode;
  thisYear: number;
  archiveYears: ArchiveYear[];
  archiveYear: number | null;
  setArchiveYear: (v: number) => void;
  exportDisabled: boolean;
  exportDisabledReason?: string;
  // Hides the office combobox (ranking view, or a user locked to one office).
  hideOffice?: boolean;
  lockOffice?: boolean;
    onOpenInsights: () => void;
  insightsOpen: boolean;
  insightsDisabled: boolean;
  insightsDisabledReason?: string;
  insightsButtonRef?: React.RefObject<HTMLButtonElement | null>;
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
        <p className="mt-1 text-md text-slate-500">CSM Responses Data Analytics</p>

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
            History
          </button>
        </div>
      </div>

      <FilterBar {...filter} />
    </div>
  );
}

/* ---------- Month helpers ---------- */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// "all", "01"-"12", or "custom" when From/To were edited by hand.
function monthValue(from: string, to: string, year: number): string {
  if (from === `${year}-01-01` && to === `${year}-12-31`) return "all";
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, "0");
    const last = new Date(year, m, 0).getDate();
    if (from === `${year}-${mm}-01` && to === `${year}-${mm}-${last}`) return mm;
  }
  return "custom";
}

/* ---------- Filter bar ---------- */

export function FilterBar({
  offices,
  officeId,
  setOfficeId,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  onExport,
  onGenerateQr,
  exporting,
  mode,
  thisYear,
  archiveYears,
  archiveYear,
  setArchiveYear,
  exportDisabled,
  exportDisabledReason,
  hideOffice = false,
  lockOffice = false,
  onOpenInsights,
  insightsOpen,
  insightsDisabled,
  insightsDisabledReason,
  insightsButtonRef,
}: FilterBarProps) {
  const officeLabelId = useId();
  const fromLabelId = useId();
  const toLabelId = useId();

  const currentMonth = monthValue(dateFrom, dateTo, thisYear);

  const onMonthChange = (v: string) => {
    if (v === "all") {
      setDateFrom(`${thisYear}-01-01`);
      setDateTo(`${thisYear}-12-31`);
    } else {
      const last = new Date(thisYear, Number(v), 0).getDate();
      setDateFrom(`${thisYear}-${v}-01`);
      setDateTo(`${thisYear}-${v}-${last}`);
    }
  };

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      {!hideOffice && (
        <div className="flex flex-col gap-1">
          <label id={officeLabelId} className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Office
          </label>
          <OfficeCombobox
            labelId={officeLabelId}
            offices={offices}
            officeId={officeId}
            setOfficeId={setOfficeId}
            locked={lockOffice}
          />
        </div>
      )}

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
        ref={insightsButtonRef}
        type="button"
        onClick={onOpenInsights}
        disabled={insightsDisabled}
        aria-haspopup="dialog"
        aria-expanded={insightsOpen}
        title={insightsDisabled ? insightsDisabledReason : undefined}
        className="mt-5 flex items-center gap-1.5 self-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        Insights
      </button>


      <ExportMenu
        onExport={onExport}
        onGenerateQr={onGenerateQr}
        exporting={exporting}
        dataExportDisabled={exportDisabled}
        dataExportDisabledReason={exportDisabledReason}
      />
    </div>
  );
}

/* ---------- Export dropdown ---------- */

const EXPORT_OPTIONS: { action: MenuAction; label: string; icon: LucideIcon }[] = [
  { action: "csv", label: "CSV File", icon: FileText },
  { action: "excel", label: "Excel Template", icon: FileSpreadsheet },
  { action: "qr", label: "Generate CSM QR", icon: QrCode },
];

function ExportMenu({
  onExport, onGenerateQr, exporting, dataExportDisabled, dataExportDisabledReason,
}: {
  onExport: (format: ExportFormat) => void;
  onGenerateQr: () => void;
  exporting: boolean;
  dataExportDisabled: boolean;
  dataExportDisabledReason?: string;
}) {
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [open, setOpen] = useState(false);

  const isDisabled = exporting;

  const focusItem = useCallback((index: number) => {
    const last = EXPORT_OPTIONS.length - 1;
    const i = Math.max(0, Math.min(index, last));
    requestAnimationFrame(() => itemRefs.current[i]?.focus());
  }, []);

  const closeMenu = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (isDisabled && open) setOpen(false);
  }, [isDisabled, open]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const handleButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (isDisabled) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      focusItem(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      focusItem(EXPORT_OPTIONS.length - 1);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      closeMenu(false);
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const current = itemRefs.current.findIndex((el) => el === document.activeElement);
    const count = EXPORT_OPTIONS.length;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusItem((current + 1) % count);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusItem(current <= 0 ? count - 1 : current - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      focusItem(0);
    } else if (e.key === "End") {
      e.preventDefault();
      focusItem(count - 1);
    } else if (e.key === "Escape") {
      e.preventDefault();
      closeMenu(true);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const choose = (action: MenuAction) => {
    if (action !== "qr" && dataExportDisabled) return;
    closeMenu(action !== "qr");
    if (action === "qr") onGenerateQr();
    else onExport(action);
  };

  return (
    <div ref={containerRef} className="relative mt-5 self-center">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        onKeyDown={handleButtonKeyDown}
        disabled={isDisabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
      >
        <Download className="h-3.5 w-3.5" />
        {exporting ? "Generating…" : "Export"}
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          aria-label="Export format"
          onKeyDown={handleMenuKeyDown}
          className="absolute right-0 z-20 mt-1 w-48 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg"
        >
          {EXPORT_OPTIONS.map((opt, i) => {
            const Icon = opt.icon;
            const itemDisabled = opt.action !== "qr" && dataExportDisabled;
            return (
              <button
                key={opt.action}
                ref={(el) => { itemRefs.current[i] = el; }}
                type="button"
                role="menuitem"
                tabIndex={-1}
                aria-disabled={itemDisabled || undefined}
                title={itemDisabled ? dataExportDisabledReason : undefined}
                onClick={() => choose(opt.action)}
                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left focus:outline-none ${
                  itemDisabled
                    ? "cursor-not-allowed text-slate-300"
                    : "text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 focus:bg-emerald-50 focus:text-emerald-700"
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${itemDisabled ? "text-slate-300" : "text-slate-400"}`}
                  aria-hidden="true"
                />
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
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
  labelId, offices, officeId, setOfficeId, locked = false,
}: {
  labelId: string;
  offices: Office[];
  officeId: string;
  setOfficeId: (v: string) => void;
  locked?: boolean;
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

  useEffect(() => {
    if (!open) setQuery(selectedOffice?.name ?? "");
  }, [selectedOffice, open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return offices;
    return [...offices]
      .filter((o) => o.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      });
  }, [offices, query]);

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
    if (locked) return;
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
          aria-expanded={!locked && open}
          aria-controls={listboxId}
          aria-autocomplete={locked ? undefined : "list"}
          type="text"
          placeholder={locked ? "Your office" : "All offices"}
          readOnly={locked}
          aria-readonly={locked || undefined}
          title={locked ? "Your account is limited to this office" : undefined}
          value={query}
          onFocus={() => { if (!locked) setOpen(true); }}
          onChange={(e) => {
            if (locked) return;
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onKeyDown={handleKeyDown}
          className={`w-full rounded-lg border py-1.5 pl-8 pr-7 text-sm focus:outline-none ${
            locked
              ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-500"
              : "cursor-text border-slate-200 bg-white text-slate-700 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/30"
          }`}
        />
        {locked ? (
          <Lock className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
        ) : (
          (query || officeId) && (
            <button
              type="button"
              tabIndex={-1}
              onClick={() => choose("", "")}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label="Clear office selection"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )
        )}
      </div>

      {open && !locked && (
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