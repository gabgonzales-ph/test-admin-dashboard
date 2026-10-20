import type { Tier, Priority } from "@/lib/csm/csmTiers";

export type FindingKind = "sqd0" | "sqd" | "cc" | "service";

export interface Finding {
  id: string;                // "sqd1", "cc_visibility", "svc:Business Permit"
  kind: FindingKind;
  label: string;
  score: number | null;      // unrounded; null when there are no eligible answers
  tier: Tier | null;         // null when below the minimum eligible answers
  priority: Priority | null;
  nEligible: number;
  nNegative: number;         // Phase 2
  nNeutral: number;          // Phase 2
  lowSample: boolean;
  verySmallSample: boolean;  // services with 3-4 eligible answers
  rankAmongSqd: number | null; // 1 = lowest among rated SQD1-8
  allowedFocusAreas: string[];
}

export const MIN_RESPONSES = 10;
export const MIN_ELIGIBLE = { sqd: 5, cc: 5, service: 3 } as const;
export const VERY_SMALL_SERVICE_MAX = 4;
export const GAP_MARGIN = 10; // provisional, pending ARTA focal person
export const GAP_INSIGHT_TEXT =
  "Overall satisfaction is lower than the dimension scores, which suggests factors not covered by the eight dimensions.";

// Shape of csm_response_stats output
export interface SqdRow {
  dim: string;
  strongly_agree: number;
  agree: number;
  neutral: number;
  disagree: number;
  strongly_disagree: number;
  not_applicable: number;
  total: number;
  overall_rating: number | null;
}
export interface CodeRow { code: string; n: number }
export interface ServiceRow {
  service: string;
  total_responses: number;
  n_eligible?: number; // missing in old archive snapshots
  overall_rating: number;
}
export interface CsmStats {
  total_responses: number;
  cc_awareness_pct: number | null;
  sqd: SqdRow[];
  cc1: CodeRow[];
  cc2: CodeRow[];
  cc3: CodeRow[];
  services: ServiceRow[];
  sqd1_8_overall_score: number | null;
  overall_satisfaction_pct: number | null;
}

export interface GapInsight { sqd0: number; pooled: number; gap: number }

export interface ServiceReviewItem extends Finding { timesAvailed: number }

export interface InsightsResult {
  enoughResponses: boolean;
  totalResponses: number;
  findings: Finding[];        // all rated items, sorted by priority then lowest score
  notEnoughData: Finding[];   // below the minimum eligible answers
  highPriority: Finding[];    // top 5 High (SQD1-8 and CC only)
  moreFindings: Finding[];    // remaining High, then Medium
  servicesToReview: {
    highVolumeLowRating: ServiceReviewItem[];
    lowVolumeLowRating: ServiceReviewItem[];
  };
  gapInsight: GapInsight | null;
}

// What Gemini receives: aggregated figures only, never comment text
export interface PackageFinding {
  id: string;
  label: string;
  kind: FindingKind;
  score: number;            // rounded to 2 decimals
  tier: Tier;
  priority: Priority;
  nEligible: number;
  rankAmongSqd: number | null;
  verySmallSample: boolean;
  allowedFocusAreas: string[];
}
export interface InsightsPackage {
  totalResponses: number;
  findings: PackageFinding[]; // rated items only (low-sample items are excluded)
}

// What Gemini returns
export interface ModelInsight { text: string; findingIds: string[] }
export interface ModelSuggestion { findingId: string; text: string; focusAreasUsed: string[] }
export interface ModelOutput {
  summary: string;
  insights: ModelInsight[];
  suggestions: ModelSuggestion[];
}

