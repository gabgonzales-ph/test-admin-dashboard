import type { ServiceReviewItem } from "@/backend/types/csm/csmInsights";
import { serviceReviewText } from "@/lib/csm/csmServiceReview";
import { fmtPct } from "../../shared";
import { CARD, GROUP_LABEL, TierBadge } from "./shared";

export function ServiceGroup({
  label, items, weakest,
}: { label: string; items: ServiceReviewItem[]; weakest: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h5 className={GROUP_LABEL}>{label}</h5>
      <ul className="space-y-2.5">
        {items.map((s) => (
          <li key={s.id} className={CARD}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[14.5px] font-semibold leading-5 text-slate-900">{s.label}</span>
              <span className="shrink-0 text-[14.5px] font-semibold tabular-nums text-slate-900">{fmtPct(s.score)}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <TierBadge tier={s.tier} />
              {typeof s.timesAvailed === "number" && <span>Times availed: {s.timesAvailed}</span>}
              {s.verySmallSample && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs text-amber-700">
                  Very small sample
                </span>
              )}
            </div>
            <p className="mt-2.5 text-sm leading-[23px] text-slate-700">{serviceReviewText(s, weakest)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}