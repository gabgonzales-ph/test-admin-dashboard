"use client";

import type { Mode } from "../shared";

// Load error, export error, and archive-mode notices shown above the stat cards.
export function DashboardBanners({
  error, exportError, onDismissExportError, mode, archiveYear, archivedAt, noArchive,
}: {
  error: boolean;
  exportError: string | null;
  onDismissExportError: () => void;
  mode: Mode;
  archiveYear: number | null;
  archivedAt?: string | null;
  noArchive: boolean;
}) {
  return (
    <>
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Couldn&apos;t load CSM data. Check your connection and try again.
        </div>
      )}

      {exportError && (
        <div role="alert" className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{exportError}</span>
          <button type="button" onClick={onDismissExportError} className="shrink-0 font-medium underline underline-offset-2 hover:text-red-900">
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
    </>
  );
}
