"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Filter,
  FileSpreadsheet,
  FileText,
  Lock,
  RotateCcw,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import { fmtDate, type Office } from "../shared";

/* ---------- Header: title and filters ---------- */

export type ExportFormat = "csv" | "excel";

// One committed selection: the year and the dates always change together.
export type RangeChange = { year: number; from: string; to: string };

export type FilterBarProps = {
  offices: Office[];
  officeId: string;
  setOfficeId: (v: string) => void;
  dateFrom: string;
  dateTo: string;
  // Commits year, From and To in a single call so the parent updates them in one render.
  onRangeChange: (r: RangeChange) => void;
  onExport: (format: ExportFormat) => void;
  exporting: boolean;
  // The current calendar year (Manila), the year being viewed, and every year with data.
  thisYear: number;
  year: number;
  years: number[];
  exportDisabled: boolean;
  exportDisabledReason?: string;
  // Hides the office combobox (ranking view, or a user locked to one office).
  hideOffice?: boolean;
  lockOffice?: boolean;
};

export function CSMHeader(props: FilterBarProps) {
  return (
    <div className="flex flex-col gap-4 pt-6 max-sm:pt-2 lg:flex-row lg:items-start lg:justify-between">
      {/* Below lg this wrapper is a size container so the title can scale with its width (cqw).
          Not applied at lg: a size container would collapse to 0 width inside the flex row. */}
      <div className="hidden sm:block max-lg:[container-type:inline-size]">
        <h2 className="whitespace-nowrap text-[min(1.875rem,5.8cqw)] font-semibold tracking-tight text-slate-900 lg:text-3xl">
          Dashboard
        
        </h2>
        <p className="mt-1 text-md text-slate-500">Data Analytics for Client Satisfaction Measurement</p>
      </div>

      <FilterBar {...props} />
    </div>
  );
}

/* ---------- Date helpers (plain YYYY-MM-DD strings, no timezone conversions) ---------- */

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`; // m is 1-12
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const firstWeekday = (y: number, m: number) => new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
const todayManila = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());

/* ---------- Year picker (custom listbox) ---------- */

function YearPicker({
  value, years, currentYear, disabled = false, onChange,
}: {
  value: number;
  years: number[];
  currentYear: number;
  disabled?: boolean;
  onChange: (y: number) => void;
}) {
  const listId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const optionRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  const openList = () => {
    if (disabled) return;
    setActive(Math.max(0, years.indexOf(value)));
    setOpen(true);
  };

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  // Move focus into the list when it opens.
  useEffect(() => {
    if (open) listRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (open) optionRefs.current[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open, close]);

  const choose = (y: number) => {
    onChange(y);
    close(true);
  };

  const onButtonKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      openList();
    }
  };

  const onListKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const last = years.length - 1;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, last));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActive(last);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      choose(years[active]);
    } else if (e.key === "Escape") {
      // Close only the list, not the whole date popover.
      e.preventDefault();
      e.stopPropagation();
      close(true);
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-label={`Year, ${value}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        title={disabled ? "A range stays within one year" : undefined}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onButtonKeyDown}
        className={`flex items-center gap-0.5 rounded-lg py-0.5 pl-2 pr-1 text-sm font-medium tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-slate-100 ${
          open ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
        }`}
      >
        {value}
        <ChevronDown
          className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          tabIndex={-1}
          aria-label="Year"
          aria-activedescendant={`${listId}-${active}`}
          onKeyDown={onListKeyDown}
          className="absolute left-1/2 top-full z-30 mt-1 max-h-48 w-36 -translate-x-1/2 overflow-auto rounded-lg border border-slate-200 bg-white p-1 text-sm shadow-lg focus:outline-none"
        >
          {years.map((y, i) => {
            const selected = y === value;
            return (
              <li
                key={y}
                id={`${listId}-${i}`}
                ref={(el) => { optionRefs.current[i] = el; }}
                role="option"
                aria-selected={selected}
                onMouseDown={(e) => { e.preventDefault(); choose(y); }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer items-center justify-between rounded-md px-2 py-1.5 tabular-nums ${
                  i === active ? "bg-emerald-50 text-emerald-700" : "text-slate-700"
                } ${selected ? "font-medium" : ""}`}
              >
                <span>
                  {y}
                  {y === currentYear && (
                    <span className="ml-1.5 text-[11px] font-normal text-emerald-600">current</span>
                  )}
                </span>
                {selected && <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/* ---------- Date range picker ---------- */

// Click a day to pick From (a single day). Click a later day to turn it into a range.
// Choosing a year from the year list commits that whole year immediately. The month arrows
// can still browse across years without committing: the year is committed together with the
// dates when a day is picked. In the current year, future days are disabled. Once a From day
// is picked, the year is locked so a range stays within one year.
function DateRangePicker({
  labelId, dateFrom, dateTo, onChange, year, years, currentYear,
}: {
  labelId: string;
  dateFrom: string;
  dateTo: string;
  onChange: (r: RangeChange) => void;
  year: number;
  years: number[];
  currentYear: number;
}) {
  const dialogId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<string | null>(null); // From picked, To still optional
  const [viewYear, setViewYear] = useState(year); // browsing only, not committed
  const [month, setMonth] = useState(1);

  const today = todayManila();
  const todayMonth = Number(today.slice(5, 7));
  const locked = anchor !== null;

  const yearList = years.length > 0 ? years : [currentYear];
  const minYear = Math.min(...yearList);
  const maxYear = Math.min(Math.max(...yearList), currentYear);
  const maxMonthFor = (y: number) => (y === currentYear ? todayMonth : 12);

  const isViewCurrentYear = viewYear === currentYear;
  const maxMonth = maxMonthFor(viewYear);
  const wholeFrom = `${year}-01-01`;
  const wholeTo = `${year}-12-31`;
  const isDefault = dateFrom === wholeFrom && dateTo === wholeTo;

  const label = isDefault
    ? `${year}`
    : dateFrom === dateTo
      ? fmtDate(dateFrom)
      : `${fmtDate(dateFrom)} – ${fmtDate(dateTo)}`;

  const closePicker = useCallback((returnFocus: boolean) => {
    setOpen(false);
    setAnchor(null);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  const openPicker = () => {
    setViewYear(year);
    setMonth(isDefault ? (year === currentYear ? todayMonth : 1) : Number(dateFrom.slice(5, 7)));
    setAnchor(null); // the first click always picks From
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) closePicker(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePicker(true);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, closePicker]);

  const commitWholeYear = (y: number) => {
    onChange({ year: y, from: `${y}-01-01`, to: `${y}-12-31` });
    closePicker(true);
  };

  const pick = (d: string) => {
    if (anchor && d >= anchor) {
      // Second click on the same or a later day: To is chosen, the range is complete.
      onChange({ year: viewYear, from: anchor, to: d });
      closePicker(true);
      return;
    }
    // First click (or a click before the current From): a single day, To stays optional.
    onChange({ year: viewYear, from: d, to: d });
    setAnchor(d);
  };

  const thisMonth = () => {
    onChange({
      year: currentYear,
      from: isoDate(currentYear, todayMonth, 1),
      to: isoDate(currentYear, todayMonth, daysInMonth(currentYear, todayMonth)),
    });
    closePicker(true);
  };

  // Choosing a year from the list commits it right away as the whole year, like the old
  // standalone Year select did. The popover stays open so a day or range can be picked next.
  const selectYear = (y: number) => {
    setViewYear(y);
    setMonth((m) => Math.min(m, maxMonthFor(y)));
    if (y !== year) onChange({ year: y, from: `${y}-01-01`, to: `${y}-12-31` });
  };

  // Month arrows roll over year boundaries unless the year is locked by a picked From day.
  const canPrev = locked ? month > 1 : month > 1 || viewYear > minYear;
  const canNext = locked ? month < maxMonth : month < maxMonth || viewYear < maxYear;

  const prevMonth = () => {
    if (month > 1) {
      setMonth(month - 1);
    } else {
      setViewYear(viewYear - 1);
      setMonth(12);
    }
  };

  const nextMonth = () => {
    if (month < maxMonth) {
      setMonth(month + 1);
    } else {
      setViewYear(viewYear + 1);
      setMonth(1);
    }
  };

  const lead = firstWeekday(viewYear, month);
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: daysInMonth(viewYear, month) }, (_, i) => isoDate(viewYear, month, i + 1)),
  ];

  const navBtn =
    "flex h-7 w-7 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent";
  const chipBtn =
    "rounded-md border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30";

  return (
    // min-w-0 lets this column shrink below its content width on small screens
    <div ref={containerRef} className="relative min-w-0">
      <div className="flex items-center gap-1.5">
        <button
          ref={buttonRef}
          type="button"
          aria-labelledby={labelId}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? dialogId : undefined}
          onClick={() => (open ? closePicker(false) : openPicker())}
          // On mobile: flex-1 so it fills the available width; on sm+ restore the fixed min-width
          className="flex flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left text-sm text-slate-700 hover:bg-slate-50 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 sm:min-w-[15rem] sm:flex-none"
        >
          <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </button>

        {!isDefault && (
          <button
            type="button"
            onClick={() => onChange({ year, from: wholeFrom, to: wholeTo })}
            title="Back to the whole year"
            // Icon-only on mobile to save space; label reappears at sm+
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Reset</span>
          </button>
        )}
      </div>

      {open && (
        <div
          id={dialogId}
          role="dialog"
          aria-label="Choose dates"
          // max-w clamps the popover to the viewport on very narrow screens
          className="absolute left-0 z-20 mt-1 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between gap-1">
            <button type="button" className={navBtn} disabled={!canPrev}
              onClick={prevMonth} aria-label="Previous month">
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1">
              <p className="text-sm font-semibold text-slate-800">{MONTHS[month - 1]}</p>
              <YearPicker
                value={viewYear}
                years={yearList}
                currentYear={currentYear}
                disabled={locked}
                onChange={selectYear}
              />
              <span className="sr-only" aria-live="polite">
                {MONTHS[month - 1]} {viewYear}
              </span>
            </div>

            <button type="button" className={navBtn} disabled={!canNext}
              onClick={nextMonth} aria-label="Next month">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-y-0.5 text-center">
            {WEEKDAYS.map((w) => (
              <span key={w} className="py-1 text-[11px] font-medium text-slate-400">{w}</span>
            ))}
            {cells.map((d, i) => {
              if (!d) return <span key={`blank-${i}`} />;
              const future = isViewCurrentYear && d > today;
              const endpoint = !isDefault && (d === dateFrom || d === dateTo);
              const inRange = !isDefault && d > dateFrom && d < dateTo;
              return (
                <button
                  key={d}
                  type="button"
                  disabled={future}
                  aria-label={fmtDate(d)}
                  aria-pressed={endpoint}
                  onClick={() => pick(d)}
                  // h-9 w-9 on mobile for a larger touch target; sm+ keeps the original h-8 w-8
                  className={`mx-auto h-9 w-9 rounded-full text-xs tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 sm:h-8 sm:w-8 ${
                    future
                      ? "cursor-not-allowed text-slate-300"
                      : endpoint
                        ? "bg-emerald-600 font-semibold text-white"
                        : inRange
                          ? "bg-emerald-50 text-emerald-700"
                          : d === today
                            ? "text-slate-800 ring-1 ring-inset ring-emerald-300 hover:bg-slate-100"
                            : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {Number(d.slice(8, 10))}
                </button>
              );
            })}
          </div>

          <p className="mt-2 text-[11px] leading-snug text-slate-400">
            {anchor
              ? "Pick a later date to make a range, or press Done for a single day. A range stays within one year."
              : "Pick a date. Pick a later date after it to make a range."}
          </p>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => commitWholeYear(viewYear)} className={chipBtn}>
                Whole year
              </button>
              {isViewCurrentYear ? (
                <button type="button" onClick={thisMonth} className={chipBtn}>
                  This month
                </button>
              ) : (
                !locked && (
                  <button type="button" onClick={() => commitWholeYear(currentYear)} className={chipBtn}>
                    This year
                  </button>
                )
              )}
            </div>
            {anchor && (
              <button
                type="button"
                onClick={() => closePicker(true)}
                className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
              >
                Done
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Filter bar ---------- */

export function FilterBar(props: FilterBarProps) {
  return (
    <>
      <DesktopFilterBar {...props} />
      <MobileFilterBar {...props} />
    </>
  );
}

/* ---------- Filter bar: sm and up ---------- */

function DesktopFilterBar({
  offices,
  officeId,
  setOfficeId,
  dateFrom,
  dateTo,
  onRangeChange,
  onExport,
  exporting,
  thisYear,
  year,
  years,
  exportDisabled,
  exportDisabledReason,
  hideOffice = false,
  lockOffice = false,
}: FilterBarProps) {
  const officeLabelId = useId();
  const dateLabelId = useId();

  return (
    <div className="hidden flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:flex">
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

      <div className="flex min-w-0 flex-col gap-1">
        <span id={dateLabelId} className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
          Date
        </span>
        <DateRangePicker
          labelId={dateLabelId}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onChange={onRangeChange}
          year={year}
          years={years}
          currentYear={thisYear}
        />
      </div>

      <ExportMenu
        onExport={onExport}
        exporting={exporting}
        dataExportDisabled={exportDisabled}
        dataExportDisabledReason={exportDisabledReason}
      />
    </div>
  );
}

/* ---------- Filter bar: phones ---------- */

// Two round icon buttons at the top right: Filter (opens a panel with Office and Date) and
// Download (the export menu). Filter changes apply immediately; the panel closes on a tap outside,
// Escape, or Done.
function MobileFilterBar({
  offices,
  officeId,
  setOfficeId,
  dateFrom,
  dateTo,
  onRangeChange,
  onExport,
  exporting,
  thisYear,
  year,
  years,
  exportDisabled,
  exportDisabledReason,
  hideOffice = false,
  lockOffice = false,
}: FilterBarProps) {
  const panelId = useId();
  const officeLabelId = useId();
  const dateLabelId = useId();
  const rowRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  // Dot on the Filter button when something other than the default view is selected.
  const filtered =
    (!hideOffice && !lockOffice && officeId !== "") ||
    year !== thisYear ||
    dateFrom !== `${year}-01-01` ||
    dateTo !== `${year}-12-31`;

  const close = useCallback((returnFocus: boolean) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // An open calendar handles its own Escape first; a second Escape then closes the panel.
      if (rowRef.current?.querySelector('[aria-label="Choose dates"]')) return;
      close(true);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  return (
    <div ref={rowRef} className="relative flex items-center justify-between gap-3 sm:hidden">
      {/* Title, top-left: plain text with a slim emerald accent bar; wraps to two lines beside the buttons. */}
      <div className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5">
        <span className="h-8 w-1 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
        <h2 className="text-xl font-semibold leading-[1.15] tracking-tight text-slate-900">
          Dashboard
        </h2>
      </div>

      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Filters"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border shadow-sm shadow-slate-900/5 transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
          open
            ? "border-emerald-500 bg-emerald-50 text-emerald-700"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
      >
        <Filter className="h-5 w-5" aria-hidden="true" />
        {filtered && (
          <span
            className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-white"
            aria-hidden="true"
          />
        )}
        {filtered && <span className="sr-only">Filters applied</span>}
      </button>

      <ExportMenu
        compact
        // The Filter panel (z-30) would cover the export menu (z-20), so close it first.
        onOpen={() => setOpen(false)}
        onExport={onExport}
        exporting={exporting}
        dataExportDisabled={exportDisabled}
        dataExportDisabledReason={exportDisabledReason}
      />

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Filters"
          className="absolute right-0 top-full z-30 mt-2 flex w-full max-w-sm flex-col gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-lg"
        >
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

          <div className="flex min-w-0 flex-col gap-1">
            <span id={dateLabelId} className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Date
            </span>
            <DateRangePicker
              labelId={dateLabelId}
              dateFrom={dateFrom}
              dateTo={dateTo}
              onChange={onRangeChange}
              year={year}
              years={years}
              currentYear={thisYear}
            />
          </div>

          <button
            type="button"
            onClick={() => close(true)}
            className="rounded-lg bg-emerald-600 py-2 text-sm font-medium text-white hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------- Export dropdown ---------- */

const EXPORT_OPTIONS: { action: ExportFormat; label: string; icon: LucideIcon }[] = [
  { action: "csv", label: "CSV File", icon: FileText },
  { action: "excel", label: "Excel Template", icon: FileSpreadsheet },
];

function ExportMenu({
  onExport, exporting, dataExportDisabled, dataExportDisabledReason, compact = false, onOpen,
}: {
  // Phones: a round icon-only button (no text).
  compact?: boolean;
  // Called when the menu is about to open (the phone bar uses it to close the Filter panel).
  onOpen?: () => void;
  onExport: (format: ExportFormat) => void;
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
      if (!open) onOpen?.();
      setOpen(true);
      focusItem(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) onOpen?.();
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

  const choose = (action: ExportFormat) => {
    if (dataExportDisabled) return;
    closeMenu(true);
    onExport(action);
  };

  return (
    // Compact: sits in the phone button row. Otherwise nudged down to line up with the inputs.
    <div ref={containerRef} className={compact ? "relative shrink-0" : "relative mt-5 self-center"}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => {
          if (!open) onOpen?.();
          setOpen((v) => !v);
        }}
        onKeyDown={handleButtonKeyDown}
        disabled={isDisabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={compact ? (exporting ? "Generating export" : "Export") : undefined}
        className={`flex items-center justify-center gap-1.5 bg-emerald-600 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 ${
          compact ? "h-11 w-11 rounded-full shadow-sm shadow-emerald-900/20 transition active:scale-95" : "rounded-lg px-3 py-1.5"
        }`}
      >
        <Download className={compact ? "h-5 w-5" : "h-3.5 w-3.5"} aria-hidden="true" />
        {!compact && (exporting ? "Generating…" : "Export")}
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
            const itemDisabled = dataExportDisabled;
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
    // w-full on mobile so it fills the col-span-2 row; sm+ restores the fixed w-80
    <div ref={containerRef} className="relative w-full sm:w-80">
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
          // text-base prevents iOS Safari auto-zoom on focus; sm+ scales back to text-sm
          className={`w-full rounded-lg border py-1.5 pl-8 pr-7 text-base focus:outline-none sm:text-sm ${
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