import { useState } from "react";
import {
  GAP_INSIGHT_TEXT, MIN_ELIGIBLE, type Finding,
} from "@/backend/types/csm/csmInsights";
import { THEME_LABEL } from "@/backend/utils/csm/csmInsightsPackage";
import type { CommentSignal, ThemeTally } from "@/backend/utils/csm/csmCommentCounts";
import { weakestSqdLabels } from "@/lib/csm/csmServiceReview";
import { fmtPct } from "../../shared";
import type { InsightsPayload } from "../useinsights";
import { Section, TierBadge } from "./shared";
import { SuggestionGroup } from "./SuggestionCards";
import { ServiceGroup } from "./ServiceGroup";
import { SuggestionBox, SQD_FALLBACK } from "./SuggestionBox";
import { SideCardProvider } from "./SideCard";

const minFor = (f: Finding) => MIN_ELIGIBLE[f.kind === "service" ? "service" : f.kind === "cc" ? "cc" : "sqd"];

function InsightIndex({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute left-0 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-emerald-50 text-[11px] font-semibold tabular-nums text-emerald-700"
    >
      {n}
    </span>
  );
}

export function Results({ payload }: { payload: InsightsPayload }) {
  const { output, analysis, gapInsight } = payload;
  const [showMore, setShowMore] = useState(false);

  const comments = payload.comments; // absent in results cached before comment analysis existed
  const signalFor = (id: string): CommentSignal | undefined => comments?.counts.bySqd[id];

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

  const showCommentsSection =
    !!comments &&
    (comments.status.pending > 0 || !!comments.status.error || comments.counts.unlinked.length > 0);

  return (
    <SideCardProvider>
    <div>
      {payload.source !== "ai" && (
        <p role="status" className="mb-5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-600">
          The AI-written summary isn&apos;t available right now. Showing the computed findings instead.
        </p>
      )}

      <div className="divide-y divide-slate-100">
        <Section title="SUMMARY">
          <p className="max-w-[62ch] text-[15.5px] leading-[27px] text-slate-900">{output.summary}</p>
          {sqd0 && (
            <p className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-slate-500">
              Overall satisfaction
              <span className="text-[17px] font-semibold leading-none tabular-nums text-slate-900">{fmtPct(sqd0.score)}</span>
              <TierBadge tier={sqd0.tier} />
            </p>
          )}
        </Section>

        <Section title="KEY INSIGHTS">
          <ol className="space-y-[18px]">
            {output.insights.map((ins, i) => (
              <li key={i} className="relative pl-7">
                <InsightIndex n={i + 1} />
                <p className="max-w-[62ch] text-[14.5px] leading-6 text-slate-700">{ins.text}</p>
                <div className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1">
                  {ins.findingIds.map((id) => {
                    const f = byId.get(id);
                    return f ? (
                      <span key={id} className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                        {f.label} · <span className="tabular-nums">{fmtPct(f.score)}</span>
                        <TierBadge tier={f.tier} />
                      </span>
                    ) : null;
                  })}
                </div>
              </li>
            ))}
            {gapInsight && (
              <li className="relative pl-7">
                <InsightIndex n={output.insights.length + 1} />
                <p className="max-w-[62ch] text-[14.5px] leading-6 text-slate-700">{GAP_INSIGHT_TEXT}</p>
                <p className="mt-1.5 text-xs text-slate-500">
                  Overall Satisfaction <span className="tabular-nums">{fmtPct(gapInsight.sqd0)}</span> vs SQD1-8{" "}
                  <span className="tabular-nums">{fmtPct(gapInsight.pooled)}</span>
                </p>
              </li>
            )}
          </ol>
        </Section>

        <Section title="SUGGESTIONS">
          {noSuggestions ? (
            <p className="text-sm text-slate-500">No item needs a suggestion.</p>
          ) : (
            <div className="space-y-[22px]">
              <SuggestionGroup
                label="High priority"
                items={showMore ? [...analysis.highPriority, ...moreHigh] : analysis.highPriority}
                suggestionFor={suggestionFor}
                signalFor={signalFor}
              />
              {moreHigh.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowMore((v) => !v)}
                  aria-expanded={showMore}
                  className="text-[13px] font-medium text-emerald-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                >
                  {showMore ? "Show fewer" : `Show ${moreHigh.length} more`}
                </button>
              )}
              <SuggestionGroup label="Medium priority" items={medium} suggestionFor={suggestionFor} signalFor={signalFor} />
            </div>
          )}
        </Section>

        {doingWell.length > 0 && (
          <Section title="STRENGTHS AND MONITORING">
            <ul className="divide-y divide-slate-100">
              {doingWell.map((f) => (
                <li key={f.id} className="flex items-baseline justify-between gap-3 py-2.5 text-sm leading-5 first:pt-0">
                  <span className="text-slate-900">{f.label}</span>
                  <span className="flex shrink-0 items-center gap-2.5 text-[13px] text-slate-700">
                    <span className="tabular-nums">{fmtPct(f.score)}</span>
                    <TierBadge tier={f.tier} />
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2.5 text-xs leading-[18px] text-slate-500">
              Outstanding results are practices to keep. Very Satisfactory results are listed for monitoring.
            </p>
          </Section>
        )}

        {hv.length + lv.length > 0 && (
          <Section title="SERVICES TO REVIEW">
            <div className="space-y-[22px]">
              <ServiceGroup label="High volume, low rating" items={hv} weakest={weakest} />
              <ServiceGroup label="Low volume, low rating" items={lv} weakest={weakest} />
            </div>
          </Section>
        )}

        {analysis.notEnoughData.length > 0 && (
          <Section title="Not enough data">
            <ul className="space-y-1.5 text-sm leading-5 text-slate-600">
              {analysis.notEnoughData.map((f) => (
                <li key={f.id}>
                  {f.label}, {f.nEligible} {f.nEligible === 1 ? "answer" : "answers"} (needs {minFor(f)})
                </li>
              ))}
            </ul>
          </Section>
        )}

        {showCommentsSection && comments && (
          <Section title="Comments">
            <div className="space-y-2 text-[13px] leading-5 text-slate-600">
              {comments.status.pending > 0 && (
                <p role="status">
                  {comments.status.pending} {comments.status.pending === 1 ? "comment is" : "comments are"} not yet
                  analyzed. Regenerate to continue.
                </p>
              )}
              {comments.status.error && (
                <p role="status">Comment analysis was unavailable, so comment mentions may be incomplete.</p>
              )}
              {comments.counts.unlinked.length > 0 && (
                <p>
                  Other topics mentioned:{" "}
                  {comments.counts.unlinked
                    .map((t: ThemeTally) => `${THEME_LABEL[t.theme]} (${t.positive + t.neutral + t.negative})`)
                    .join(", ")}
                  .
                </p>
              )}
            </div>
          </Section>
        )}
<div className="py-6 last:pb-0">
  <SuggestionBox
    key={payload.generated_at}
    labelFor={(id) => byId.get(id)?.label ?? SQD_FALLBACK[id] ?? "Other topics"}
  />
</div>
      </div>
    </div>
    </SideCardProvider>
  );
}