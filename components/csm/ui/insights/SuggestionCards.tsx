import { useRef } from "react";
import type { Finding, ModelSuggestion } from "@/backend/types/csm/csmInsights";
import type { CommentSignal } from "@/backend/utils/csm/csmCommentCounts";
import { fmtPct } from "../../shared";
import { CARD, GROUP_LABEL, TierBadge } from "./shared";
import { CommentMentions } from "./CommentMentions";
import { FocusAreasCard, useSideCard } from "./SideCard";

export function SuggestionGroup({
  label, items, suggestionFor, signalFor,
}: {
  label: string;
  items: Finding[];
  suggestionFor: (id: string) => ModelSuggestion | undefined;
  signalFor: (id: string) => CommentSignal | undefined;
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <h5 className={GROUP_LABEL}>{label}</h5>
      <ul className="space-y-2.5">
        {items.map((f) => (
          <SuggestionCard key={f.id} finding={f} suggestion={suggestionFor(f.id)} signal={signalFor(f.id)} />
        ))}
      </ul>
    </div>
  );
}

// Comment rows show their own card, so the card-level handlers ignore events that come from them.
const fromCommentRow = (t: EventTarget) => !!(t as HTMLElement).closest?.("[data-comment-row]");

function SuggestionCard({
  finding, suggestion, signal,
}: { finding: Finding; suggestion?: ModelSuggestion; signal?: CommentSignal }) {
  // Always show the full framework list; the text names only the one or two it starts with
  const areas = finding.allowedFocusAreas;
  const side = useSideCard();
  const ref = useRef<HTMLLIElement>(null);
  const cardId = `focus:${finding.id}`;

  const open = () => {
    if (ref.current && areas.length > 0) side.show(cardId, ref.current, <FocusAreasCard areas={areas} />);
  };

  return (
    <li
      ref={ref}
      tabIndex={areas.length > 0 ? 0 : undefined}
      onMouseOver={(e) => { if (!fromCommentRow(e.target)) open(); }}
      onMouseLeave={() => side.hideAny()}
      onFocus={(e) => { if (!fromCommentRow(e.target)) open(); }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) side.hideAny();
      }}
      className={`${CARD} outline-none transition-colors hover:border-slate-300 focus-visible:ring-2 focus-visible:ring-emerald-500/30`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[14.5px] font-semibold leading-5 text-slate-900">{finding.label}</span>
        <span className="shrink-0 text-[14.5px] font-semibold tabular-nums text-slate-900">{fmtPct(finding.score)}</span>
      </div>
      <div className="mt-1">
        <TierBadge tier={finding.tier} />
      </div>
      <p className="mt-2.5 text-sm leading-[23px] text-slate-700">
        {suggestion?.text ?? "No suggestion text available."}
      </p>
      {signal && signal.total > 0 && <CommentMentions findingId={finding.id} signal={signal} />}

      {/* Read by screen readers, and shown inline on touch screens where there is no hover */}
      {areas.length > 0 && (
        <div className="sr-only [@media(hover:none)]:not-sr-only [@media(hover:none)]:mt-3 [@media(hover:none)]:border-t [@media(hover:none)]:border-slate-200/70 [@media(hover:none)]:pt-2.5">
          <p className="text-xs font-medium text-slate-500">Focus areas</p>
          <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-[18px] text-slate-600">
            {areas.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}