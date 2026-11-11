"use client";

import { useCallback, useState } from "react";
import type { ExportFormat } from "../ui/header";
import { downloadQrs } from "../ui/qrdownload";
import type { CsmScope } from "./types";

// CSV/Excel export and QR download, with a shared "exporting" flag and error banner.
// Exports read the live records for the selected date range, whatever the year.
export function useCsmExport(args: {
  officeId: string;
  dateFrom: string;
  dateTo: string;
  restricted: boolean;
  scope: CsmScope | null;
  openQrModal: () => void;
}) {
  const { officeId, dateFrom, dateTo, restricted, scope, openQrModal } = args;
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const exportFile = useCallback(async (format: ExportFormat) => {
    if (exporting) return;
    setExporting(true);
    setExportError(null);
    const kind = format === "excel" ? "Excel template" : "CSV file";
    try {
      const params = new URLSearchParams();
      if (officeId) params.set("office_id", officeId);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);

      const suffix = format === "excel" ? "/excel" : "";
      const url = `/api/csm-response/export${suffix}`;

      const res = await fetch(`${url}?${params.toString()}`);
      if (!res.ok) {
        let message = `Couldn't generate the ${kind}. Please try again.`;
        try {
          const body = await res.json();
          const serverMessage =
            body?.error?.message ?? body?.message ?? (typeof body?.error === "string" ? body.error : null);
          if (typeof serverMessage === "string" && serverMessage) message = serverMessage;
        } catch {
          /* non-JSON error body: keep the default message */
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition");
      const match = disposition?.match(/filename="([^"]+)"/);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = match?.[1] ?? (format === "excel" ? "CSM_Tally_Sheet.xlsx" : "CSM_Tally_Sheet.csv");
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch (err) {
      setExportError(
        err instanceof Error && err.message ? err.message : `Couldn't generate the ${kind}. Please try again.`,
      );
    } finally {
      setExporting(false);
    }
  }, [officeId, dateFrom, dateTo, exporting]);

  // Full access: pick offices in the modal. Restricted: download their own QR directly.
  const generateQr = useCallback(async () => {
    if (!restricted) {
      openQrModal();
      return;
    }
    if (!scope?.office_id || !scope.office_slug) {
      setExportError("Your office couldn't be found. Contact an administrator.");
      return;
    }
    setExporting(true);
    setExportError(null);
    try {
      await downloadQrs([
        { id: scope.office_id, name: scope.office_name ?? scope.office_slug, slug: scope.office_slug },
      ]);
    } catch (e) {
      setExportError(
        e instanceof Error && e.message ? e.message : "Couldn't download the QR code. Please try again.",
      );
    } finally {
      setExporting(false);
    }
  }, [restricted, scope, openQrModal]);

  return {
    exporting,
    exportError,
    dismissExportError: () => setExportError(null),
    exportFile,
    generateQr,
  };
}