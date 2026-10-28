"use client";

import { useEffect, useId, useRef } from "react";
import { motion, useReducedMotion } from "framer-motion";

import { X } from "lucide-react";
import { GeminiIcon } from "./ActionsFab";
import { useCsmInsights } from "./useinsights";
import { ScopeContext } from "./insights/ScopeContext";
import { ActionButton } from "./insights/ActionButton";
import { Results } from "./insights/Results";
import { AlertsButton, AlertsStack, useAlerts } from "./insights/Alerts";
import { fmtTime } from "./insights/shared";

/* ---------- Panel (right side, non-modal) ---------- */

export function InsightsPanel({
  officeId, dateFrom, dateTo, scopeLabel, onClose,
}: { officeId: string; dateFrom: string; dateTo: string; scopeLabel: string; onClose: () => void }) {
  const headingId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { state, generating, retryIn, notice, generate } = useCsmInsights({ officeId, dateFrom, dateTo });
  const alerts = useAlerts(state.kind === "ready" ? state.payload : null);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <motion.section
      ref={panelRef}
      initial={reduceMotion ? { opacity: 0 } : { x: "100%" }}
      animate={reduceMotion ? { opacity: 1 } : { x: 0 }}
      exit={reduceMotion ? { opacity: 0 } : { x: "100%" }}
      transition={{ duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] }}
      role="dialog"
      aria-modal="false"
      aria-labelledby={headingId}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      }}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl outline-none sm:max-w-lg"
    >
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 pb-4 pt-[18px] sm:px-6">
        <div className="min-w-0">
          <h3 id={headingId} className="flex items-center gap-2 text-[17px] font-semibold leading-6 tracking-[-0.005em] text-slate-900">
            <GeminiIcon className="h-4 w-4 text-emerald-600" />
            Insights and Suggestions
          </h3>
          {/* Once results are ready the scope is shown in the footer instead */}
          {state.kind !== "ready" && <p className="mt-0.5 truncate text-[12.5px] leading-[18px] text-slate-500">{scopeLabel}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <AlertsButton state={alerts} />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close insights"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <AlertsStack state={alerts} />
        <div className="h-full overflow-y-auto" aria-live="polite">
          <div className="space-y-5 px-4 pb-7 pt-4 sm:px-6">
            {notice && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {notice}
              </p>
            )}

            {state.kind === "loading" && (
              <div className="space-y-3" aria-busy="true" aria-label="Loading insights">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-16 w-full animate-pulse rounded-lg bg-slate-100" />
                ))}
                {generating && <p className="text-center text-xs text-slate-400">Generating insights. This usually takes a few seconds.</p>}
              </div>
            )}

            {state.kind === "idle" && (
              <div className="py-12 text-center">
                <p className="text-sm text-slate-600">No insights generated yet for this selection.</p>
                <div className="mt-4">
                  <ActionButton label="Generate insights" onClick={() => generate(false)} generating={generating} retryIn={retryIn} />
                </div>
              </div>
            )}

            {state.kind === "not_enough" && (
              <div className="py-12 text-center">
                <p role="status" className="text-sm text-slate-500">
                  Not enough responses yet. Insights need at least {state.minimum} responses, and this selection has {state.total}.
                </p>
                <div className="mt-4">
                  <ActionButton label="Check again" onClick={() => generate(false)} generating={generating} retryIn={retryIn} />
                </div>
              </div>
            )}

            {state.kind === "error" && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-3 text-sm text-red-700">
                <p>{state.message}</p>
                <div className="mt-3">
                  <ActionButton label="Try again" onClick={() => generate(false)} generating={generating} retryIn={retryIn} />
                </div>
              </div>
            )}

            {state.kind === "ready" && (
              <div className={generating ? "opacity-60" : ""}>
                <ScopeContext.Provider value={{ officeId, dateFrom, dateTo }}>
                  <Results payload={state.payload} />
                </ScopeContext.Provider>
              </div>
            )}
          </div>
        </div>
      </div>

      {state.kind === "ready" && (
        <div className="shrink-0 space-y-2.5 border-t border-slate-200 bg-slate-50 px-4 pb-4 pt-3.5 text-xs leading-[18px] text-slate-500 sm:px-6">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate">{scopeLabel}</p>
              <p>
                Based on {state.payload.analysis.totalResponses} responses · {fmtTime(state.payload.generated_at)}
              </p>
            </div>
            <ActionButton
              label={state.payload.source === "ai" ? "Regenerate" : "Try again"}
              onClick={() => generate(true)}
              generating={generating}
              retryIn={retryIn}
            />
          </div>
          {state.payload.source === "ai" && <p>AI-generated, may be inaccurate.</p>}
        </div>
      )}
    </motion.section>
  );
}