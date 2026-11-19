"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { ClipboardCheck, Hash, Smile } from "lucide-react";
import { StatCard, CCStatCard, LegendPanel, type StatBreakdown } from "../ui/satcards";
import {
  CC1_LABELS, CC2_LABELS, CC3_LABELS, SQD0_LEGEND, ccBreakdown, fmtPct, interpret,
  type CCItem, type CSMStats,
} from "../shared";

export function StatCardsRow({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  // Controlled tooltip for the Total card (only one open at a time). The two SQD cards don't use
  // this: they share one legend panel, handled below.
  const [openTip, setOpenTip] = useState<string | null>(null);
  const tip = (id: string) => ({
    tipOpen: openTip === id,
    onTipOpen: () => setOpenTip(id),
    onTipClose: () => setOpenTip((cur) => (cur === id ? null : cur)),
  });

  // iOS Safari doesn't always blur a focused card when you tap empty space, so close on any
  // tap outside the cards too.
  useEffect(() => {
    if (!openTip) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest("[data-stat-tip]")) setOpenTip(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [openTip]);

  const sqd0Row = (stats?.sqd ?? []).find((r) => r.dim === "sqd0");

  // Mobile: the two SQD cards share one legend. Tapping either card toggles it, so tapping the
  // second card while it is open closes it. Tapping anywhere else also closes it.
  const legendId = useId();
  const [legendOpen, setLegendOpen] = useState(false);
  const toggleLegend = useCallback(() => setLegendOpen((v) => !v), []);
  const sharedLegend = { open: legendOpen, onToggle: toggleLegend, panelId: legendId };

  useEffect(() => {
    if (!legendOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (t?.closest("[data-legend-trigger]") || t?.closest(`[id="${legendId}"]`)) return;
      setLegendOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLegendOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [legendOpen, legendId]);

  const sqd0Interp = loading ? null : interpret(sqd0Row?.overall_rating ?? null, SQD0_LEGEND);
  const sqd18Interp = loading ? null : interpret(stats?.sqd1_8_overall_score ?? null, SQD0_LEGEND);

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
    // Mobile: 2 columns. Total and Citizen's Charter span both; the two SQD cards sit side by side.
    <div className="relative grid grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        index={0}
        icon={Hash}
        tone="emerald"
        label="Total responses"
        value={loading ? null : (stats?.total_responses ?? 0).toLocaleString()}
        breakdown={channelBreakdown}
        {...tip("total")}
        className="col-span-2 sm:col-span-1"
        compactRow
      />

      <CCStatCard index={1} items={ccItems} loading={loading} className="col-span-2 sm:col-span-1" />

      <StatCard
        index={2}
        icon={Smile}
        tone="violet"
        label="OVERALL SATISFACTION (SQD0)"
        shortLabel="SQD0"
        caption="OVERALL SATISFACTION"
        value={loading ? null : fmtPct(sqd0Row?.overall_rating ?? null)}
        legend={SQD0_LEGEND}
        interpretation={sqd0Interp}
        sharedLegend={sharedLegend}
      />

      <StatCard
        index={3}
        icon={ClipboardCheck}
        tone="sky"
        tooltipAlign="end"
        label="TOTAL OVERALL SCORE (SQD1-8)"
        shortLabel="SQD1-8"
        caption="OVERALL SCORE"
        value={loading ? null : fmtPct(stats?.sqd1_8_overall_score ?? null)}
        legend={SQD0_LEGEND}
        interpretation={sqd18Interp}
        sharedLegend={sharedLegend}
      />

      {/* Mobile only: one full-width legend under the grid, the same place whichever card was tapped. */}
      <LegendPanel
        id={legendId}
        open={legendOpen}
        legend={SQD0_LEGEND}
        marks={[
          { label: "SQD0", rating: sqd0Interp?.rating },
          { label: "SQD1-8", rating: sqd18Interp?.rating },
        ]}
        className="sm:hidden"
      />
    </div>
  );
}