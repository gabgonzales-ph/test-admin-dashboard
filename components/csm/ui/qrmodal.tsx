"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, QrCode, Search, X } from "lucide-react";
import type { Office } from "../shared";
import { downloadQrs } from "./qrdownload";

export function GenerateQr({ offices, onClose }: { offices: Office[]; onClose: () => void }) {
  const [selected, setSelected] = useState<Set<string>>(new Set()); // office ids
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return offices
      .filter((o) => !q || o.name.toLowerCase().includes(q))
      .sort((a, b) => (a.office_no ?? 9999) - (b.office_no ?? 9999) || a.name.localeCompare(b.name));
  }, [offices, query]);

  const allVisibleSelected = visible.length > 0 && visible.every((o) => selected.has(o.id));

  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAllVisible = () =>
    setSelected((prev) => {
      const next = new Set(prev);
      visible.forEach((o) => (allVisibleSelected ? next.delete(o.id) : next.add(o.id)));
      return next;
    });

  // Escape closes, Tab/Shift+Tab stay inside the dialog, focus returns to the
  // element that opened it.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) {
        onClose();
        return;
      }
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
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

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.();
    };
  }, [onClose, busy]);


const generate = async () => {
  setBusy(true);
  setError(null);
  setWarning(null);
  try {
    const chosen = offices.filter((o) => selected.has(o.id));
    const { missing } = await downloadQrs(chosen);
    if (missing.length) setWarning(`No QR file found for: ${missing.join(", ")}`);
    else onClose();
  } catch (e) {
    setError(e instanceof Error ? e.message : "Something went wrong.");
  } finally {
    setBusy(false);
  }
};

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-slate-900/30"
        onClick={() => !busy && onClose()}
        aria-hidden="true"
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="generate-qr-title"
        className="relative flex max-h-[85vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h3 id="generate-qr-title" className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <QrCode className="h-4 w-4 text-emerald-600" />
            Generate CSM QR
          </h3>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 pt-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search offices"
              aria-label="Search offices"
              className="w-full rounded-lg border border-slate-200 py-1.5 pl-8 pr-3 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
            <input
              type="checkbox"
              checked={allVisibleSelected}
              onChange={toggleAllVisible}
              className="h-4 w-4 rounded border-slate-300 accent-emerald-600"
            />
            Select all{query ? " shown" : ""}
          </label>
        </div>

        <ul className="mt-2 flex-1 divide-y divide-slate-100 overflow-y-auto px-5">
          {visible.length === 0 ? (
            <li className="py-6 text-center text-sm text-slate-400">No offices match</li>
          ) : (
            visible.map((o) => (
              <li key={o.id}>
                <label className="flex cursor-pointer items-center gap-3 py-2 text-sm text-slate-700">
                  <input
                    type="checkbox"
                    checked={selected.has(o.id)}
                    onChange={() => toggle(o.id)}
                    className="h-4 w-4 shrink-0 rounded border-slate-300 accent-emerald-600"
                  />
                  <span className="truncate">{o.name}</span>
                </label>
              </li>
            ))
          )}
        </ul>

        <div className="border-t border-slate-100 px-5 py-4">
          {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
          {warning && <p role="status" className="mb-3 text-sm text-amber-700">{warning}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">{selected.size} selected</span>
            <button
              type="button"
              onClick={generate}
              disabled={busy || selected.size === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            >
              <Download className="h-3.5 w-3.5" />
              {busy ? "Generating…" : "Generate"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}