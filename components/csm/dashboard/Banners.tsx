"use client";

// Load error and export error notices shown above the stat cards.
export function DashboardBanners({
  error, exportError, onDismissExportError,
}: {
  error: boolean;
  exportError: string | null;
  onDismissExportError: () => void;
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
    </>
  );
}