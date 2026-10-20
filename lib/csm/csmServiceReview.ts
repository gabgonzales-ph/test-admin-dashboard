import type { InsightsResult, ServiceReviewItem } from "@/backend/types/csm/csmInsights";

// The office's weakest rated SQD1-8 dimensions (rank 1 = lowest).
export function weakestSqdLabels(analysis: InsightsResult, count = 2): string[] {
  return analysis.findings
    .filter((f) => f.kind === "sqd" && f.rankAmongSqd !== null && (f.priority === "High" || f.priority === "Medium"))
    .sort((a, b) => a.rankAmongSqd! - b.rankAmongSqd!)
    .slice(0, count)
    .map((f) => f.label);
}

const joinLabels = (l: string[]) =>
  l.length <= 1 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l[l.length - 1]}`;

export function serviceReviewText(item: ServiceReviewItem, weakest: string[]): string {
  const score = `${(item.score ?? 0).toFixed(2)}%`;
  const basis = item.verySmallSample
    ? `based on only ${item.nEligible} answers`
    : `from ${item.nEligible} answers`;
  const areas = weakest.length
    ? ` The focus areas of the office's weakest dimensions (${joinLabels(weakest)}) are a place to start.`
    : "";
  return `Review this service's process from start to finish. It scored ${score} (${item.tier}), ${basis}.${areas}`;
}