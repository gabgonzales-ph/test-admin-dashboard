"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Download, FileText, Loader2, Lock, X } from "lucide-react";
import type { Office } from "../shared";

type Lang = "tl" | "en";

const LANGS: { id: Lang; label: string }[] = [
  { id: "tl", label: "Tagalog" },
  { id: "en", label: "English" },
];

// The download name is the file's own name in storage, sent by the server in Content-Disposition.
const FALLBACK_NAME: Record<Lang, string> = { tl: "csm-tl-v2.pdf", en: "csm-en-v2.pdf" };

function filenameFrom(res: Response, lang: Lang) {
  const header = res.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(header);
  return match?.[1] ?? FALLBACK_NAME[lang];
}

// Adjust if your API is mounted somewhere else.
const ENDPOINT = "/api/csm-response/form-template";

type Entry =
  | { status: "loading" }
  | { status: "ready"; url: string; filename: string }
  | { status: "error"; message: string };

// One cached PDF per (language, office) pair.
const keyOf = (lang: Lang, office: string) => `${lang}|${office}`;

const FOCUSABLE =
  'button:not([disabled]), select:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function FormPreviewModal({
  open,
  onClose,
  officeId,
  offices,
  restricted,
}: {
  open: boolean;
  onClose: () => void;
  /** The dashboard's current office filter. For restricted users this is their own (locked) office. */
  officeId: string;
  offices: Office[];
  restricted: boolean;
}) {
  const titleId = useId();
  const reduceMotion = useReducedMotion();
  const dialogRef = useRef<HTMLDivElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  // Bumped on close so a fetch that finishes afterwards does not leak a blob URL.
  const generation = useRef(0);

  const [lang, setLang] = useState<Lang>("tl");
  // Full-access users may pick another office; null means "use the dashboard's current office".
  const [picked, setPicked] = useState<string | null>(null);
  const office = restricted ? officeId : picked ?? officeId;

  const entriesRef = useRef<Record<string, Entry>>({});
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const put = useCallback((key: string, entry: Entry) => {
    entriesRef.current = { ...entriesRef.current, [key]: entry };
    setEntries(entriesRef.current);
  }, []);

  const clearAll = useCallback(() => {
    for (const e of Object.values(entriesRef.current)) if (e.status === "ready") URL.revokeObjectURL(e.url);
    entriesRef.current = {};
    setEntries({});
  }, []);

  const load = useCallback(
    async (target: Lang, officeFilter: string) => {
      const key = keyOf(target, officeFilter);
      const existing = entriesRef.current[key];
      if (existing && existing.status !== "error") return; // already loading or ready

      const gen = generation.current;
      put(key, { status: "loading" });

      try {
        const params = new URLSearchParams({ lang: target });
        if (officeFilter) params.set("office_id", officeFilter);
        const res = await fetch(`${ENDPOINT}?${params.toString()}`, { cache: "no-store" });
        if (!res.ok) {
          let message = "The form could not be loaded.";
          try {
            const body = await res.json();
            message = body?.error?.message ?? body?.message ?? message;
          } catch {
            /* not JSON */
          }
          throw new Error(message);
        }
        const type = res.headers.get("content-type") ?? "";
        if (!type.includes("pdf")) throw new Error("The server did not return a PDF.");
        const filename = filenameFrom(res, target);
        const url = URL.createObjectURL(await res.blob());
        if (gen !== generation.current) {
          URL.revokeObjectURL(url);
          return;
        }
        put(key, { status: "ready", url, filename });
      } catch (e) {
        if (gen !== generation.current) return;
        put(key, { status: "error", message: e instanceof Error ? e.message : "The form could not be loaded." });
      }
    },
    [put],
  );

  // Load the selected version when the dialog opens, or the language or office changes.
  useEffect(() => {
    if (open) void load(lang, office);
  }, [open, lang, office, load]);

  // On close: free the blob URLs and start fresh next time (so a replaced template is picked up).
  useEffect(() => {
    if (open) return;
    generation.current += 1;
    clearAll();
    setPicked(null);
  }, [open, clearAll]);

  // Free everything on unmount.
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  // Focus handling and scroll lock, like the other dashboard dialogs.
  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() =>
      dialogRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus(),
    );
    return () => {
      document.body.style.overflow = prevOverflow;
      openerRef.current?.focus?.();
    };
  }, [open]);

  const sortedOffices = useMemo(
    () =>
      [...offices].sort(
        (a, b) => (a.office_no ?? 9999) - (b.office_no ?? 9999) || a.name.localeCompare(b.name),
      ),
    [offices],
  );
  const officeName = sortedOffices.find((o) => o.id === office)?.name ?? null;

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab") return;
    const nodes = dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE);
    if (!nodes || nodes.length === 0) return;
    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const onRadioKey = (e: React.KeyboardEvent) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const next: Lang = lang === "tl" ? "en" : "tl";
    setLang(next);
    requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLElement>(`[data-lang="${next}"]`)?.focus());
  };

  const key = keyOf(lang, office);
  const entry = entries[key];
  const current = LANGS.find((l) => l.id === lang)!;

  const download = () => {
    if (entry?.status !== "ready") return;
    const a = document.createElement("a");
    a.href = entry.url;
    a.download = entry.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
        >
          <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} aria-hidden="true" />

          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            onKeyDown={onKeyDown}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 12, scale: reduceMotion ? 1 : 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : 12, scale: reduceMotion ? 1 : 0.98 }}
            transition={{ duration: reduceMotion ? 0 : 0.22 }}
            className="relative flex h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <FileText className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                <h2 id={titleId} className="text-base font-semibold text-slate-900">
                  Download CSM Form
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <div role="radiogroup" aria-label="Form language" className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  {LANGS.map((l) => {
                    const active = l.id === lang;
                    return (
                      <button
                        key={l.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        tabIndex={active ? 0 : -1}
                        data-lang={l.id}
                        onClick={() => setLang(l.id)}
                        onKeyDown={onRadioKey}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                          active ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        {l.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Office: locked for restricted users, selectable for full-access users */}
            <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-slate-50/60 px-5 py-2.5">
              <span className="text-xs font-medium text-slate-600">Office Name:</span>
              {restricted ? (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700">
                  <Lock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {officeName ?? "Your office"}
                </span>
              ) : (
                <select
                  aria-label="Office to print on the form"
                  value={office}
                  onChange={(e) => setPicked(e.target.value)}
                  className="max-w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 sm:min-w-72"
                >
                  <option value="">No office name (blank)</option>
                  {sortedOffices.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Preview */}
            <div className="relative min-h-0 flex-1 bg-slate-100">
              {(!entry || entry.status === "loading") && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-slate-500" role="status">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-600" aria-hidden="true" />
                  Loading {current.label} form...
                </div>
              )}

              {entry?.status === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center" role="alert">
                  <p className="text-sm text-slate-700">{entry.message}</p>
                  <button
                    type="button"
                    onClick={() => void load(lang, office)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  >
                    Try again
                  </button>
                </div>
              )}

              {entry?.status === "ready" && (
                <iframe
                  key={key}
                  src={`${entry.url}#toolbar=0&navpanes=0&view=FitH`}
                  title={`${current.label} CSM form preview`}
                  className="h-full w-full border-0 bg-white"
                />
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-3">
              <p className="text-xs text-slate-500">
                Blank form for printing.{" "}
                {officeName
                  ? "The office name is printed under the header."
                  : "No office is selected, so the office name line is left blank."}{" "}
                If the preview does not appear on your device, use Download.
              </p>
              <button
                type="button"
                onClick={download}
                disabled={entry?.status !== "ready"}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download Form
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}