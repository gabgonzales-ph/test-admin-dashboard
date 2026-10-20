import type { InsightsResult, InsightsPackage } from "@/backend/types/csm/csmInsights";

export function buildPackage(r: InsightsResult): InsightsPackage {
  return {
    totalResponses: r.totalResponses,
    findings: r.findings.map((f) => ({
      id: f.id,
      label: f.label,
      kind: f.kind,
      score: Math.round(f.score! * 100) / 100,
      tier: f.tier!,
      priority: f.priority!,
      nEligible: f.nEligible,
      rankAmongSqd: f.rankAmongSqd,
      verySmallSample: f.verySmallSample,
      allowedFocusAreas: f.allowedFocusAreas,
    })),
  };
}