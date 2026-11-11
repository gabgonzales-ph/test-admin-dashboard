"use client";

import { ClipboardCheck, Hash, Smile } from "lucide-react";
import { StatCard, CCStatCard, type StatBreakdown } from "../ui/satcards";
import {
  CC1_LABELS, CC2_LABELS, CC3_LABELS, SQD0_LEGEND, ccBreakdown, fmtPct, interpret,
  type CCItem, type CSMStats,
} from "../shared";

export function StatCardsRow({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  const sqd0Row = (stats?.sqd ?? []).find((r) => r.dim === "sqd0");

  const cc1 = ccBreakdown(stats?.cc1 ?? [], "cc1");
  const cc2 = ccBreakdown(stats?.cc2 ?? [], "cc2");
  const cc3 = ccBreakdown(stats?.cc3 ?? [], "cc3");
  const bpPct = (bp: number) => fmtPct(bp / 100);
  const awareBp = (cc1.bp["1"] ?? 0) + (cc1.bp["2"] ?? 0) + (cc1.bp["3"] ?? 0);

  const ccItems: CCItem[] = [
    {
      label: "Awareness",
      value: cc1.total === 0 ? null : bpPct(awareBp),
      tooltipTitle: "How this is computed",
      lines: [
        { label: CC1_LABELS["1"], value: bpPct(cc1.bp["1"] ?? 0) },
        { label: CC1_LABELS["2"], value: bpPct(cc1.bp["2"] ?? 0) },
        { label: CC1_LABELS["3"], value: bpPct(cc1.bp["3"] ?? 0) },
      ],
      sum: { label: "Sum", value: bpPct(awareBp) },
    },
    {
      label: "Visibility",
      value: cc2.total === 0 ? null : bpPct(cc2.bp["1"] ?? 0),
      tooltipTitle: "How this is computed",
      lines: [{ label: CC2_LABELS["1"], value: bpPct(cc2.bp["1"] ?? 0) }],
    },
    {
      label: "Helpfulness",
      value: cc3.total === 0 ? null : bpPct(cc3.bp["1"] ?? 0),
      tooltipTitle: "How this is computed",
      lines: [{ label: CC3_LABELS["1"], value: bpPct(cc3.bp["1"] ?? 0) }],
    },
  ];

  // Online vs on-site (written) counts for the Total responses tooltip.
  // No tooltip while loading or when the stats do not carry the split (for example archive snapshots).
  const online = stats?.online_responses;
  const written = stats?.written_responses;
  const channelBreakdown: StatBreakdown | undefined =
    !loading && typeof online === "number" && typeof written === "number"
      ? {
          title: "Responses by Type",
          lines: [
            { label: "Online", value: online.toLocaleString() },
            { label: "On-site", value: written.toLocaleString() },
          ],
          sum: { label: "Total", value: (stats?.total_responses ?? online + written).toLocaleString() },
        }
      : undefined;

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        index={0}
        icon={Hash}
        tone="emerald"
        label="Total responses"
        value={loading ? null : (stats?.total_responses ?? 0).toLocaleString()}
        breakdown={channelBreakdown}
      />

      <CCStatCard index={1} items={ccItems} loading={loading} />

      <StatCard
        index={2}
        icon={Smile}
        tone="violet"
        label="Overall Satisfaction (SQD0)"
        value={loading ? null : fmtPct(sqd0Row?.overall_rating ?? null)}
        legend={SQD0_LEGEND}
        interpretation={loading ? null : interpret(sqd0Row?.overall_rating ?? null, SQD0_LEGEND)}
      />

      <StatCard
        index={3}
        icon={ClipboardCheck}
        tone="sky"
        label="Total overall score (SQD1-8)"
        value={loading ? null : fmtPct(stats?.sqd1_8_overall_score ?? null)}
        legend={SQD0_LEGEND}
        interpretation={loading ? null : interpret(stats?.sqd1_8_overall_score ?? null, SQD0_LEGEND)}
      />
    </div>
  );
}