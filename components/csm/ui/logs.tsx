"use client";

import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import {
  CC1_LABELS,
  CC2_LABELS,
  CC3_LABELS,
  SQD_LABELS,
  fmtDate,
  sqdTone,
  timeAgo,
  titleCase,
  type LogRowData,
} from "../shared";

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

/* ---------- Recent responses sidebar (full-height, right side) ---------- */

export function LogsPanel({
  rows, loading, error, hasMore, showOffice, scopeLabel, onLoadMore, onBack,
}: {
  rows: LogRowData[];
  loading: boolean;
  error: boolean;
  hasMore: boolean;
  showOffice: boolean;
  scopeLabel: string;
  onLoadMore: () => void;
  onBack: () => void;
}) {
  const headingId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const reduceMotion = useReducedMotion();

  // Move focus into the dialog when it opens.
  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  // Escape closes; Tab / Shift+Tab are trapped inside the dialog.
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onBack();
      return;
    }
    if (e.key !== "Tab") return;

    const panel = panelRef.current;
    if (!panel) return;
    const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (el) => !el.hasAttribute("disabled") && el.offsetParent !== null
    );
    if (items.length === 0) {
      e.preventDefault();
      panel.focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;

    if (e.shiftKey && (active === first || active === panel)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <motion.section
      ref={panelRef}
      initial={reduceMotion ? { opacity: 0 } : { x: "100%" }}
      animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { x: "100%" }}
      transition={{
        duration: reduceMotion ? 0 : 0.28,
        ease: [0.22, 1, 0.36, 1],
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby={headingId}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="absolute inset-y-0 right-0 z-10 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl outline-none sm:max-w-lg"
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h3 id={headingId} className="text-sm font-semibold text-slate-900">
            Recent responses
          </h3>
          <p className="mt-0.5 truncate text-xs text-slate-500">{scopeLabel}</p>
        </div>
        <button
          type="button"
          onClick={onBack}
          aria-label="Close recent responses"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && (
          <p role="alert" className="m-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            Couldn't load responses. Try again.
          </p>
        )}

        {!error && !loading && rows.length === 0 && (
          <p className="py-16 text-center text-sm text-slate-400">No responses in this range.</p>
        )}

        {rows.map((row) => (
          <LogRow
            key={row.id}
            row={row}
            showOffice={showOffice}
            open={openId === row.id}
            onToggle={() => setOpenId((id) => (id === row.id ? null : row.id))}
          />
        ))}

        {loading && (
          <div className="space-y-3 p-4 sm:px-6" aria-busy="true" aria-label="Loading responses">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-14 w-full animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        )}
      </div>

      {hasMore && !loading && (
        <div className="shrink-0 border-t border-slate-200 p-3 text-center">
          <button
            type="button"
            onClick={onLoadMore}
            className="rounded-lg border border-slate-200 px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            Load more
          </button>
        </div>
      )}
    </motion.section>
  );
}

/* ---------- One response row ---------- */

function LogRow({
  row, showOffice, open, onToggle,
}: { row: LogRowData; showOffice: boolean; open: boolean; onToggle: () => void }) {
  const sqd0 = row.sqd0 === "Not Applicable" ? "N/A" : row.sqd0;

  return (
    <div className={`border-b border-slate-100 last:border-b-0 ${open ? "bg-slate-50/70" : ""}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="block w-full px-4 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50 sm:px-6"
      >
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-xs font-semibold tabular-nums text-slate-900">
            {row.control_no ?? "No control no."}
          </span>
          <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(row.created_at)}</span>
        </div>
        <p className="mt-0.5 text-xs text-slate-600">
          {showOffice && row.office_name ? `${row.office_name} · ` : ""}
          {row.service ?? "—"}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {row.client_type && (
            <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600">
              {titleCase(row.client_type)}
            </span>
          )}
          <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${sqdTone(row.sqd0)}`}>
            {sqd0 ?? "—"}
          </span>
          <span className="text-[11px] text-slate-400">{fmtDate(row.transaction_date)}</span>
        </div>
        {!open && row.comments && (
          <p className="mt-1.5 truncate text-xs text-slate-400">{row.comments}</p>
        )}
      </button>

      {open && (
        <div className="space-y-4 px-4 pb-4 text-xs sm:px-6">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
            <Detail label="Sex · Age" value={`${row.sex ? titleCase(row.sex) : "—"} · ${row.age ?? "—"}`} />
            <Detail label="Region" value={row.region ?? "—"} />
            <Detail label="Email" value={row.email_address ?? "—"} />
          </div>

          <div className="grid gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-slate-400">Citizen&apos;s Charter</p>
              <p className="text-slate-700">CC1: {row.cc1 != null ? CC1_LABELS[String(row.cc1)] ?? row.cc1 : "—"}</p>
              <p className="text-slate-700">CC2: {row.cc2 != null ? CC2_LABELS[String(row.cc2)] ?? row.cc2 : "—"}</p>
              <p className="text-slate-700">CC3: {row.cc3 != null ? CC3_LABELS[String(row.cc3)] ?? row.cc3 : "—"}</p>
            </div>

            <div className="space-y-1">
              <p className="text-[11px] font-medium text-slate-400">Service quality</p>
              {(["sqd1", "sqd2", "sqd3", "sqd4", "sqd5", "sqd6", "sqd7", "sqd8"] as const).map((k) => (
                <div key={k} className="flex items-baseline justify-between gap-3">
                  <span className="text-slate-600">{SQD_LABELS[k]}</span>
                  <span className="shrink-0 text-slate-900">{row[k] ?? "—"}</span>
                </div>
              ))}
            </div>
          </div>

          <Detail label="Comment" value={row.comments || "—"} />
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-medium text-slate-400">{label}</p>
      <p className="break-words text-slate-800">{value}</p>
    </div>
  );
}