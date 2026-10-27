import type { InsightsResult, InsightsPackage } from "@/backend/types/csm/csmInsights";
import type { CommentCounts } from "@/backend/utils/csm/csmCommentCounts";
import type { Theme } from "@/backend/types/csm/csmComments";

export const THEME_LABEL: Record<Theme, string> = {
  waiting_time: "waiting time and delays",
  requirements_mismatch: "requirements differing from what was announced",
  complicated_process: "complicated steps or payment process",
  hard_to_find_info: "hard-to-find information",
  fees_costs: "fees and costs",
  fairness_security: "fairness and security concerns",
  staff_courtesy: "staff courtesy and helpfulness",
  staff_slow: "staff slow to respond",
  request_denied_or_unmet: "requests denied, unexplained or unmet",
  physical_facilities: "physical facilities",
  online_system: "online or system services",
  other: "other topics",
};

export function buildPackage(r: InsightsResult, counts?: CommentCounts): InsightsPackage {
  const findings = r.findings.map((f) => {
    const sig = f.kind === "sqd" ? counts?.bySqd[f.id] : undefined;
    return {
      id: f.id, label: f.label, kind: f.kind,
      score: Math.round(f.score! * 100) / 100,
      tier: f.tier!, priority: f.priority!,
      nEligible: f.nEligible, rankAmongSqd: f.rankAmongSqd,
      verySmallSample: f.verySmallSample,
      allowedFocusAreas: f.allowedFocusAreas,
      ...(sig && sig.total > 0 && {
        comments: {
          positive: sig.positive, negative: sig.negative,
          neutral: sig.neutral, total: sig.total,
          themes: sig.themes.map((t) => THEME_LABEL[t.theme]),
          relatedOnly: sig.relatedOnly,
        },
      }),
    };
  });

  const ranked = findings
    .filter((f) => f.kind === "sqd" || f.kind === "cc")
    .sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));

  return {
    totalResponses: r.totalResponses,
    findings,
    highlights: {
      overallId: findings.some((f) => f.id === "sqd0") ? "sqd0" : null,
      lowest: ranked.slice(0, 2).map((f) => f.id),
      highest: ranked.length > 2 ? ranked[ranked.length - 1].id : null,
    },
  };
}