"use client";

import { useEffect, useRef, useState } from "react";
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
} from "./shared";

/* ---------- Recent responses sidebar ---------- */

export function LogsSidebar({
  rows, loading, error, hasMore, showOffice, scopeLabel, onLoadMore, onClose,
}: {
  rows: LogRowData[];
  loading: boolean;
  error: boolean;
  hasMore: boolean;
  showOffice: boolean;
  scopeLabel: string;
  onLoadMore: () => void;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    panelRef.current?.focus();
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !panelRef.current) return;
    const focusable = panelRef.current.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <aside
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-label="Recent responses"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="sticky top-0 ml-auto flex h-screen w-full flex-col border-l border-slate-200 bg-white outline-none md:w-[48%]"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Recent responses</h3>
          <p className="mt-0.5 text-xs text-slate-500">{scopeLabel}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close recent responses"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {error && (
          <p className="m-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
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
          <div className="space-y-3 p-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-14 w-full animate-pulse rounded-lg bg-slate-100" />
            ))}
          </div>
        )}
      </div>

      {hasMore && !loading && (
        <div className="border-t border-slate-200 p-3 text-center">
          <button
            type="button"
            onClick={onLoadMore}
            className="rounded-lg border border-slate-200 px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            Load more
          </button>
        </div>
      )}
    </aside>
  );
}

/* ---------- One response row ---------- */

function LogRow({
  row, showOffice, open, onToggle,
}: { row: LogRowData; showOffice: boolean; open: boolean; onToggle: () => void }) {
  const sqd0 = row.sqd0 === "Not Applicable" ? "N/A" : row.sqd0;

  return (
    <div className={`border-b border-slate-100 ${open ? "bg-slate-50/70" : ""}`}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="block w-full px-4 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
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
        <div className="space-y-3 px-4 pb-4 text-xs">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            <Detail label="Sex · Age" value={`${row.sex ? titleCase(row.sex) : "—"} · ${row.age ?? "—"}`} />
            <Detail label="Region" value={row.region ?? "—"} />
            <Detail label="Email" value={row.email_address ?? "—"} />
          </div>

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
