"use client";

import { useEffect, useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { RefreshCw, Sparkles, X } from "lucide-react";
import {
  GAP_INSIGHT_TEXT, MIN_ELIGIBLE,
  type Finding, type ModelSuggestion, type ServiceReviewItem,
} from "@/backend/types/csm/csmInsights";
import { serviceReviewText, weakestSqdLabels } from "@/lib/csm/csmServiceReview";
import { SQD0_LEGEND, fmtPct } from "../shared";
import { useCsmInsights, type InsightsPayload } from "./useinsights";

const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })
    .format(new Date(iso));

const minFor = (f: Finding) => MIN_ELIGIBLE[f.kind === "service" ? "service" : f.kind === "cc" ? "cc" : "sqd"];

/* ---------- Panel (right side, non-modal) ---------- */

export function InsightsPanel({
  officeId, dateFrom, dateTo, scopeLabel, onClose,
}: { officeId: string; dateFrom: string; dateTo: string; scopeLabel: string; onClose: () => void }) {
  const headingId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { state, generating, retryIn, notice, generate } = useCsmInsights({ officeId, dateFrom, dateTo });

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
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-6">
        <div className="min-w-0">
          <h3 id={headingId} className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
            Insights
          </h3>
          <p className="mt-0.5 truncate text-xs text-slate-500">{scopeLabel}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close insights"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto" aria-live="polite">
        <div className="space-y-5 p-4 sm:p-6">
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
              <Results payload={state.payload} />
            </div>
          )}
        </div>
      </div>

      {state.kind === "ready" && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-500 sm:px-6">
          <span>
            Based on {state.payload.analysis.totalResponses} responses · {fmtTime(state.payload.generated_at)}
          </span>
          <ActionButton
            label={state.payload.source === "ai" ? "Regenerate" : "Try again"}
            onClick={() => generate(true)}
            generating={generating}
            retryIn={retryIn}
          />
        </div>
      )}
    </motion.section>
  );
}

/* ---------- Results ---------- */

function Results({ payload }: { payload: InsightsPayload }) {
  const { output, analysis, gapInsight } = payload;
  const [showMore, setShowMore] = useState(false);

  const byId = new Map(analysis.findings.map((f) => [f.id, f]));
  const suggestionFor = (id: string) => output.suggestions.find((s) => s.findingId === id);
  const moreHigh = analysis.moreFindings.filter((f) => f.priority === "High");
  const medium = analysis.moreFindings.filter((f) => f.priority === "Medium");
  const doingWell = analysis.findings.filter(
    (f) => f.kind !== "service" && (f.priority === "Strength" || f.priority === "Monitor"),
  );
  const weakest = weakestSqdLabels(analysis);
  const sqd0 = byId.get("sqd0");
  const { highVolumeLowRating: hv, lowVolumeLowRating: lv } = analysis.servicesToReview;
  const noSuggestions = analysis.highPriority.length + moreHigh.length + medium.length === 0;

  return (
    <div className="space-y-6">
      {payload.source === "ai" ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          AI-generated, may be inaccurate.
        </p>
      ) : (
        <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          The AI-written summary isn&apos;t available right now. Showing the computed findings instead.
        </p>
      )}

      <Section title="Summary">
        <p className="text-sm leading-relaxed text-slate-700">{output.summary}</p>
        {sqd0 && (
          <p className="mt-2 flex items-center gap-2 text-xs text-slate-500">
            Overall satisfaction: <span className="tabular-nums">{fmtPct(sqd0.score)}</span>
            <TierBadge tier={sqd0.tier} />
          </p>
        )}
      </Section>

      <Section title="Key insights">
        <ul className="space-y-3">
          {output.insights.map((ins, i) => (
            <li key={i} className="text-sm text-slate-700">
              <p className="leading-relaxed">{ins.text}</p>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1">
                {ins.findingIds.map((id) => {
                  const f = byId.get(id);
                  return f ? (
                    <span key={id} className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                      {f.label} · {fmtPct(f.score)}
                      <TierBadge tier={f.tier} />
                    </span>
                  ) : null;
                })}
              </div>
            </li>
          ))}
          {gapInsight && (
            <li className="text-sm text-slate-700">
              <p className="leading-relaxed">{GAP_INSIGHT_TEXT}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Overall Satisfaction {fmtPct(gapInsight.sqd0)} vs SQD1-8 {fmtPct(gapInsight.pooled)}
              </p>
            </li>
          )}
        </ul>
      </Section>

      <Section title="Suggestions">
        {noSuggestions ? (
          <p className="text-sm text-slate-400">No item needs a suggestion.</p>
        ) : (
          <div className="space-y-5">
            <SuggestionGroup
              label="High priority"
              items={showMore ? [...analysis.highPriority, ...moreHigh] : analysis.highPriority}
              suggestionFor={suggestionFor}
            />
            {moreHigh.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMore((v) => !v)}
                aria-expanded={showMore}
                className="text-xs font-medium text-emerald-700 hover:underline focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                {showMore ? "Show fewer" : `Show ${moreHigh.length} more`}
              </button>
            )}
            <SuggestionGroup label="Medium priority" items={medium} suggestionFor={suggestionFor} />
          </div>
        )}
      </Section>

      {doingWell.length > 0 && (
        <Section title="Strengths and items to monitor">
          <ul className="divide-y divide-slate-100">
            {doingWell.map((f) => (
              <li key={f.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                <span className="text-slate-800">{f.label}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                  <span className="tabular-nums">{fmtPct(f.score)}</span>
                  <TierBadge tier={f.tier} />
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-400">
            Outstanding results are practices to keep. Very Satisfactory results are listed for monitoring.
          </p>
        </Section>
      )}

      {hv.length + lv.length > 0 && (
        <Section title="Services to review">
          <ServiceGroup label="High volume, low rating" items={hv} weakest={weakest} />
          <ServiceGroup label="Low volume, low rating" items={lv} weakest={weakest} />
        </Section>
      )}

      {analysis.notEnoughData.length > 0 && (
        <Section title="Not enough data">
          <ul className="space-y-1 text-sm text-slate-600">
            {analysis.notEnoughData.map((f) => (
              <li key={f.id}>
                {f.label}, {f.nEligible} {f.nEligible === 1 ? "answer" : "answers"} (needs {minFor(f)})
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

/* ---------- Pieces ---------- */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">{title}</h4>
      {children}
    </section>
  );
}

function TierBadge({ tier }: { tier: string | null }) {
  const t = SQD0_LEGEND.find((l) => l.rating === tier);
  if (!t) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${t.text}`}>
      <span className={`h-2 w-2 rounded-full ${t.dot}`} aria-hidden="true" />
      {t.rating}
    </span>
  );
}

function ActionButton({
  label, onClick, generating, retryIn,
}: { label: string; onClick: () => void; generating: boolean; retryIn: number }) {
  const waiting = retryIn > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={generating || waiting}
      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
    >
      <RefreshCw className={`h-3.5 w-3.5 ${generating ? "animate-spin" : ""}`} aria-hidden="true" />
      {generating ? "Generating…" : waiting ? `Please wait ${retryIn}s` : label}
    </button>
  );
}

function SuggestionGroup({
  label, items, suggestionFor,
}: { label: string; items: Finding[]; suggestionFor: (id: string) => ModelSuggestion | undefined }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h5 className="mb-1.5 text-xs font-semibold text-slate-700">{label}</h5>
      <ul className="space-y-2">
        {items.map((f) => (
          <SuggestionCard key={f.id} finding={f} suggestion={suggestionFor(f.id)} />
        ))}
      </ul>
    </div>
  );
}

function SuggestionCard({ finding, suggestion }: { finding: Finding; suggestion?: ModelSuggestion }) {
  const areas = suggestion?.focusAreasUsed ?? finding.allowedFocusAreas;
  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium text-slate-900">{finding.label}</span>
        <span className="shrink-0 text-xs tabular-nums text-slate-600">{fmtPct(finding.score)}</span>
      </div>
      <div className="mt-0.5">
        <TierBadge tier={finding.tier} />
      </div>
      <p className="mt-2 text-sm leading-relaxed text-slate-700">
        {suggestion?.text ?? "No suggestion text available."}
      </p>
      {areas.length > 0 && (
        <details className="mt-2 text-xs text-slate-600">
          <summary className="cursor-pointer select-none font-medium text-slate-500 hover:text-slate-700">
            Focus areas ({areas.length})
          </summary>
          <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
            {areas.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

function ServiceGroup({
  label, items, weakest,
}: { label: string; items: ServiceReviewItem[]; weakest: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="mt-3 first:mt-0">
      <h5 className="mb-1.5 text-xs font-semibold text-slate-700">{label}</h5>
      <ul className="space-y-2">
        {items.map((s) => (
          <li key={s.id} className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium text-slate-900">{s.label}</span>
              <span className="shrink-0 text-xs tabular-nums text-slate-600">{fmtPct(s.score)}</span>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <TierBadge tier={s.tier} />
              {typeof s.timesAvailed === "number" && <span>Times availed: {s.timesAvailed}</span>}
              {s.verySmallSample && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-700">
                  Very small sample
                </span>
              )}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-700">{serviceReviewText(s, weakest)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}