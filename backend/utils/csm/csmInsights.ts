
import { getTier, getPriority } from "@/lib/csm/csmTiers";
import { getFocusAreas } from "@/backend/config/csm/csmRecommendations";
import {
  MIN_RESPONSES,
  MIN_ELIGIBLE,
  VERY_SMALL_SERVICE_MAX,
  GAP_MARGIN,
  NO_SERVICE_LABEL,
  type Finding,
  type CsmStats,
  type InsightsResult,
  type GapInsight,
} from "@/backend/types/csm/csmInsights";

const SQD_LABELS: Record<string, string> = {
  sqd0: "Overall Satisfaction",
  sqd1: "Responsiveness",
  sqd2: "Reliability",
  sqd3: "Access and Facilities",
  sqd4: "Communication",
  sqd5: "Costs",
  sqd6: "Integrity",
  sqd7: "Assurance",
  sqd8: "Outcome",
};

const PRIORITY_ORDER = {
  High: 0,
  Medium: 1,
  Monitor: 2,
  Strength: 3,
} as const;

function build(
  base: Pick<Finding, "id" | "kind" | "label">,
  positive: number,
  eligible: number,
  min: number,
  verySmall = false,
): Finding {
  const lowSample = eligible < min;
  const score = eligible > 0 ? (100 * positive) / eligible : null;
  const tier = !lowSample && score !== null ? getTier(score) : null;
  const priority = tier ? getPriority(tier) : null;

  return {
    ...base,
    score,
    tier,
    priority,
    nEligible: eligible,
    nNegative: 0,
    nNeutral: 0,
    lowSample,
    verySmallSample: verySmall && !lowSample,
    rankAmongSqd: null,
    // Only Satisfactory, Fair and Poor results get a suggestion (Part A).
    allowedFocusAreas:
      priority === "Medium" || priority === "High"
        ? getFocusAreas(base.id)
        : [],
  };
}

const ccCount = (
  rows: { code: string; n: number }[],
  code: string,
) => Number(rows.find((r) => r.code === code)?.n ?? 0);

export function computeFindings(stats: CsmStats): InsightsResult {
  const total = Number(stats.total_responses ?? 0);

  const empty: InsightsResult = {
    enoughResponses: false,
    totalResponses: total,
    findings: [],
    notEnoughData: [],
    highPriority: [],
    moreFindings: [],
    servicesToReview: {
      highVolumeLowRating: [],
      lowVolumeLowRating: [],
    },
    gapInsight: null,
  };

  if (total < MIN_RESPONSES) return empty;

  const all: Finding[] = [];

  // SQDs: scores recomputed from counts so they stay unrounded.
  for (const r of stats.sqd ?? []) {
    // total counts given answers only (blank ones are left out by csm_response_stats).
    const eligible = r.total - r.not_applicable;
    const positive = r.strongly_agree + r.agree;

    all.push(
      build(
        {
          id: r.dim,
          kind: r.dim === "sqd0" ? "sqd0" : "sqd",
          label: SQD_LABELS[r.dim] ?? r.dim,
        },
        positive,
        eligible,
        MIN_ELIGIBLE.sqd,
      ),
    );
  }

  // Rank among SQD1-8 (1 = lowest score), rated items only.
  all
    .filter(
      (f) =>
        f.kind === "sqd" &&
        f.score !== null &&
        !f.lowSample,
    )
    .sort((a, b) => a.score! - b.score!)
    .forEach((f, i) => {
      f.rankAmongSqd = i + 1;
    });

  // Citizen's Charter.
  // Awareness: CC1 codes 1-3 over codes 1-4, matching the dashboard card.
  const cc1Elig = ["1", "2", "3", "4"].reduce(
    (sum, code) => sum + ccCount(stats.cc1, code),
    0,
  );

  all.push(
    build(
      { id: "cc_awareness", kind: "cc", label: "CC Awareness" },
      ccCount(stats.cc1, "1") +
        ccCount(stats.cc1, "2") +
        ccCount(stats.cc1, "3"),
      cc1Elig,
      MIN_ELIGIBLE.cc,
    ),
  );

  // Visibility: CC2 code 1 over codes 1-4 (code 5 = no answer).
  const cc2Elig = ["1", "2", "3", "4"].reduce(
    (sum, code) => sum + ccCount(stats.cc2, code),
    0,
  );

  all.push(
    build(
      { id: "cc_visibility", kind: "cc", label: "CC Visibility" },
      ccCount(stats.cc2, "1"),
      cc2Elig,
      MIN_ELIGIBLE.cc,
    ),
  );

  // Helpfulness: CC3 code 1 over codes 1-3 (code 4 = no answer).
  const cc3Elig = ["1", "2", "3"].reduce(
    (sum, code) => sum + ccCount(stats.cc3, code),
    0,
  );

  all.push(
    build(
      { id: "cc_helpfulness", kind: "cc", label: "CC Helpfulness" },
      ccCount(stats.cc3, "1"),
      cc3Elig,
      MIN_ELIGIBLE.cc,
    ),
  );

  // Services: rating is the SQD0 score; n_eligible comes from the database.
  // "Not specified" groups forms with a blank service; it is not a service to review.
  const services = (stats.services ?? []).filter((s) => s.service !== NO_SERVICE_LABEL).map((s) => {
    const eligible = s.n_eligible ?? 0;
    const positive = Math.round(
      (s.overall_rating / 100) * eligible,
    );

    const f = build(
      {
        id: `svc:${s.service}`,
        kind: "service",
        label: s.service,
      },
      positive,
      eligible,
      MIN_ELIGIBLE.service,
      eligible <= VERY_SMALL_SERVICE_MAX,
    );

    return { f, volume: s.total_responses };
  });

  all.push(...services.map((s) => s.f));

  const rated = all.filter((f) => !f.lowSample && f.priority);

  rated.sort(
    (a, b) =>
      PRIORITY_ORDER[a.priority!] - PRIORITY_ORDER[b.priority!] ||
      a.score! - b.score!,
  );

  const notEnoughData = all.filter((f) => f.lowSample);

  // Suggestions: SQD1-8 and CC items rated Medium or High.
  // Never SQD0, never services.
  const suggestable = rated.filter(
    (f) =>
      f.kind !== "service" &&
      f.kind !== "sqd0" &&
      (f.priority === "High" || f.priority === "Medium"),
  );

  const topFive = suggestable
    .filter((f) => f.priority === "High")
    .slice(0, 5);

  // Rest of High, then Medium.
  const more = suggestable.filter((f) => !topFive.includes(f));

  // Services to review: top third by volume among rated services,
  // rated Fair or Poor.
  const ratedSvc = services.filter(
    (s) => !s.f.lowSample && s.f.priority === "High",
  );

  const volumes = services
    .filter((s) => !s.f.lowSample)
    .map((s) => s.volume)
    .sort((a, b) => b - a);

  const cutoff =
    volumes[Math.max(0, Math.ceil(volumes.length / 3) - 1)] ??
    Infinity;

  const hv = ratedSvc
    .filter((s) => s.volume >= cutoff)
    .map((s) => ({ ...s.f, timesAvailed: s.volume }));

  const lv = ratedSvc
    .filter((s) => s.volume < cutoff)
    .map((s) => ({ ...s.f, timesAvailed: s.volume }));

  // Gap rule: SQD0 well below the pooled SQD1-8 score (Part E).
  const sqd0 = all.find((f) => f.id === "sqd0");
  const pooled = stats.sqd1_8_overall_score;

  let gapInsight: GapInsight | null = null;

  if (
    sqd0 &&
    !sqd0.lowSample &&
    sqd0.score !== null &&
    pooled !== null
  ) {
    const gap = pooled - sqd0.score;

    if (gap >= GAP_MARGIN) {
      gapInsight = {
        sqd0: sqd0.score,
        pooled,
        gap,
      };
    }
  }

  return {
    enoughResponses: true,
    totalResponses: total,
    findings: rated,
    notEnoughData,
    highPriority: topFive,
    moreFindings: more,
    servicesToReview: {
      highVolumeLowRating: hv,
      lowVolumeLowRating: lv,
    },
    gapInsight,
  };
}
