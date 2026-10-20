
// tests/csm/csmInsights.test.ts
import { describe, it, expect } from "vitest";
import { computeFindings } from "@/backend/utils/csm/csmInsights";
import type { CsmStats } from "@/backend/types/csm/csmInsights";
import {
  getFocusAreas,
  RECOMMENDATION_FRAMEWORK,
} from "@/backend/config/csm/csmRecommendations";

// Real output of csm_response_stats on the 10-response seed data
// (services now include n_eligible).
const stats: CsmStats = {
  total_responses: 10,
  cc_awareness_pct: 60,
  sqd1_8_overall_score: 74.32,
  overall_satisfaction_pct: 66.67,
  cc1: [
    { code: "1", n: 4 },
    { code: "2", n: 2 },
    { code: "3", n: 1 },
    { code: "4", n: 3 },
  ],
  cc2: [
    { code: "1", n: 3 },
    { code: "2", n: 2 },
    { code: "3", n: 1 },
    { code: "4", n: 1 },
    { code: "5", n: 3 },
  ],
  cc3: [
    { code: "1", n: 4 },
    { code: "2", n: 2 },
    { code: "3", n: 1 },
    { code: "4", n: 3 },
  ],
  sqd: [
    {
      dim: "sqd0",
      agree: 3,
      total: 10,
      neutral: 1,
      disagree: 1,
      not_applicable: 1,
      overall_rating: 66.67,
      strongly_agree: 3,
      strongly_disagree: 1,
    },
    {
      dim: "sqd1",
      agree: 5,
      total: 10,
      neutral: 1,
      disagree: 1,
      not_applicable: 0,
      overall_rating: 80,
      strongly_agree: 3,
      strongly_disagree: 0,
    },
    {
      dim: "sqd2",
      agree: 4,
      total: 10,
      neutral: 3,
      disagree: 1,
      not_applicable: 0,
      overall_rating: 60,
      strongly_agree: 2,
      strongly_disagree: 0,
    },
    {
      dim: "sqd3",
      agree: 5,
      total: 10,
      neutral: 1,
      disagree: 1,
      not_applicable: 0,
      overall_rating: 70,
      strongly_agree: 2,
      strongly_disagree: 1,
    },
    {
      dim: "sqd4",
      agree: 6,
      total: 10,
      neutral: 1,
      disagree: 0,
      not_applicable: 0,
      overall_rating: 90,
      strongly_agree: 3,
      strongly_disagree: 0,
    },
    {
      dim: "sqd5",
      agree: 2,
      total: 10,
      neutral: 0,
      disagree: 1,
      not_applicable: 6,
      overall_rating: 75,
      strongly_agree: 1,
      strongly_disagree: 0,
    },
    {
      dim: "sqd6",
      agree: 3,
      total: 10,
      neutral: 2,
      disagree: 1,
      not_applicable: 0,
      overall_rating: 70,
      strongly_agree: 4,
      strongly_disagree: 0,
    },
    {
      dim: "sqd7",
      agree: 4,
      total: 10,
      neutral: 1,
      disagree: 2,
      not_applicable: 0,
      overall_rating: 60,
      strongly_agree: 2,
      strongly_disagree: 1,
    },
    {
      dim: "sqd8",
      agree: 7,
      total: 10,
      neutral: 1,
      disagree: 0,
      not_applicable: 0,
      overall_rating: 90,
      strongly_agree: 2,
      strongly_disagree: 0,
    },
  ],
  services: [
    {
      service: "Service B",
      overall_rating: 50,
      total_responses: 5,
      n_eligible: 4,
    },
    {
      service: "Service A",
      overall_rating: 75,
      total_responses: 4,
      n_eligible: 4,
    },
    {
      service: "Issuance of Employee ID Cards for Regular Employees",
      overall_rating: 100,
      total_responses: 1,
      n_eligible: 1,
    },
  ],
};

const result = computeFindings(stats);

const find = (id: string) =>
  [...result.findings, ...result.notEnoughData].find((f) => f.id === id)!;

describe("computeFindings: response minimum", () => {
  it("accepts exactly 10 responses", () => {
    expect(result.enoughResponses).toBe(true);
  });

  it("rejects 9 responses and returns no findings", () => {
    const r = computeFindings({ ...stats, total_responses: 9 });

    expect(r.enoughResponses).toBe(false);
    expect(r.totalResponses).toBe(9);
    expect(r.findings).toHaveLength(0);
    expect(r.highPriority).toHaveLength(0);
  });
});

describe("computeFindings: SQD tiers and priorities", () => {
  it.each([
    ["sqd0", 66.67, "Fair", "High"],
    ["sqd1", 80, "Satisfactory", "Medium"],
    ["sqd2", 60, "Fair", "High"],
    ["sqd3", 70, "Fair", "High"],
    ["sqd4", 90, "Very Satisfactory", "Monitor"],
    ["sqd6", 70, "Fair", "High"],
    ["sqd7", 60, "Fair", "High"],
    ["sqd8", 90, "Very Satisfactory", "Monitor"],
  ])("%s scores %d -> %s / %s", (id, score, tier, priority) => {
    const f = find(id);

    expect(f.score).toBeCloseTo(score, 1);
    expect(f.tier).toBe(tier);
    expect(f.priority).toBe(priority);
    expect(f.lowSample).toBe(false);
  });

  it("treats exactly 60.00 as Fair, not Poor (inclusive lower bound)", () => {
    expect(find("sqd2").tier).toBe("Fair");
  });

  it("puts sqd5 in Not enough data (4 eligible, needs 5)", () => {
    const f = find("sqd5");

    expect(f.nEligible).toBe(4);
    expect(f.lowSample).toBe(true);
    expect(f.tier).toBeNull();
    expect(f.priority).toBeNull();
    expect(result.notEnoughData.map((x) => x.id)).toContain("sqd5");
    expect(result.findings.map((x) => x.id)).not.toContain("sqd5");
  });
});

describe("computeFindings: Citizen's Charter", () => {
  it("awareness = CC1 codes 1-3 over 10 = 70.00 (matches the dashboard card)", () => {
    const f = find("cc_awareness");

    expect(f.nEligible).toBe(10);
    expect(f.score).toBeCloseTo(70, 5);
    expect(f.tier).toBe("Fair");
  });

  it("visibility = 3/7, excluding CC2 'No answer' (code 5)", () => {
    const f = find("cc_visibility");

    expect(f.nEligible).toBe(7);
    expect(f.score).toBeCloseTo(42.857, 2);
    expect(f.tier).toBe("Poor");
    expect(f.priority).toBe("High");
  });

  it("helpfulness = 4/7, excluding CC3 'No answer' (code 4)", () => {
    const f = find("cc_helpfulness");

    expect(f.nEligible).toBe(7);
    expect(f.score).toBeCloseTo(57.143, 2);
    expect(f.tier).toBe("Poor");
  });

  it("handles empty CC rows without crashing", () => {
    const r = computeFindings({ ...stats, cc1: [], cc2: [], cc3: [] });
    const ids = r.notEnoughData.map((f) => f.id);

    expect(ids).toEqual(
      expect.arrayContaining([
        "cc_awareness",
        "cc_visibility",
        "cc_helpfulness",
      ]),
    );
    expect(
      r.notEnoughData.find((f) => f.id === "cc_visibility")!.score,
    ).toBeNull();
  });
});

describe("computeFindings: services", () => {
  it("Service B: 4 eligible, 50%, Poor, very small sample", () => {
    const f = find("svc:Service B");

    expect(f.nEligible).toBe(4);
    expect(f.score).toBeCloseTo(50, 5);
    expect(f.tier).toBe("Poor");
    expect(f.verySmallSample).toBe(true);
    expect(f.lowSample).toBe(false);
  });

  it("Service A: 4 eligible, 75%, Fair, very small sample", () => {
    const f = find("svc:Service A");

    expect(f.score).toBeCloseTo(75, 5);
    expect(f.tier).toBe("Fair");
    expect(f.verySmallSample).toBe(true);
  });

  it("Employee ID Cards: 1 eligible goes to Not enough data", () => {
    const f = find("svc:Issuance of Employee ID Cards for Regular Employees");

    expect(f.lowSample).toBe(true);
    expect(f.verySmallSample).toBe(false);
    expect(f.priority).toBeNull();
  });

  it("treats a missing n_eligible (old archive snapshot) as not enough data", () => {
    const r = computeFindings({
      ...stats,
      services: [
        {
          service: "Old Service",
          overall_rating: 50,
          total_responses: 8,
        },
      ],
    });

    const f = r.notEnoughData.find((x) => x.id === "svc:Old Service")!;

    expect(f.lowSample).toBe(true);
  });

  it("splits services to review by volume (top third = Service B)", () => {
    expect(
      result.servicesToReview.highVolumeLowRating.map((f) => f.label),
    ).toEqual(["Service B"]);
    expect(
      result.servicesToReview.lowVolumeLowRating.map((f) => f.label),
    ).toEqual(["Service A"]);
  });
});

describe("computeFindings: ranking and ordering", () => {
  it("ranks SQD1-8 from lowest score; sqd2 and sqd7 tie for the bottom two", () => {
    expect([1, 2]).toContain(find("sqd2").rankAmongSqd);
    expect([1, 2]).toContain(find("sqd7").rankAmongSqd);
    expect(find("sqd8").rankAmongSqd).toBe(7);
  });

  it("gives no rank to sqd0, sqd5 (low sample), CC items or services", () => {
    expect(find("sqd0").rankAmongSqd).toBeNull();
    expect(find("sqd5").rankAmongSqd).toBeNull();
    expect(find("cc_visibility").rankAmongSqd).toBeNull();
    expect(find("svc:Service B").rankAmongSqd).toBeNull();
  });

  it("high priority is the 5 lowest non-service High items, lowest score first", () => {
    const ids = result.highPriority.map((f) => f.id);

    expect(ids).toHaveLength(5);
    expect(ids.slice(0, 2)).toEqual(["cc_visibility", "cc_helpfulness"]);
    expect(ids.slice(2)).toEqual(
      expect.arrayContaining(["sqd2", "sqd7", "sqd3"]),
    );
  });

  it("moreFindings = rest of High, then Medium; never SQD0", () => {
    expect(result.moreFindings.map((f) => f.id).sort()).toEqual([
      "cc_awareness",
      "sqd1",
      "sqd6",
    ]);
  });

  it("never lists a service among the high-priority suggestions", () => {
    const all = [...result.highPriority, ...result.moreFindings];

    expect(all.some((f) => f.kind === "service")).toBe(false);
  });

  it("sorts findings by priority, then lowest score", () => {
    const order = { High: 0, Medium: 1, Monitor: 2, Strength: 3 } as const;

    for (let i = 1; i < result.findings.length; i++) {
      const a = result.findings[i - 1];
      const b = result.findings[i];
      const pa = order[a.priority!];
      const pb = order[b.priority!];

      expect(pa < pb || (pa === pb && a.score! <= b.score!)).toBe(true);
    }
  });
});

describe("framework wiring", () => {
  it("High items get their focus areas (exact framework wording)", () => {
    expect(find("sqd2").allowedFocusAreas).toContain(
      "Consistency among staff members",
    );
    expect(find("cc_visibility").allowedFocusAreas).toHaveLength(3);
  });

  it("Medium (Satisfactory) items get focus areas", () => {
    expect(find("sqd1").priority).toBe("Medium");
    expect(find("sqd1").allowedFocusAreas).toContain("Queue handling");
  });

  it("Monitor items (Very Satisfactory) get no focus areas", () => {
    expect(find("sqd4").priority).toBe("Monitor");
    expect(find("sqd4").allowedFocusAreas).toEqual([]);
    expect(find("sqd8").allowedFocusAreas).toEqual([]);
  });

  it("low-sample items get none", () => {
    expect(find("sqd5").allowedFocusAreas).toEqual([]);
    expect(find("svc:Service B").allowedFocusAreas).toEqual([]);
  });

  it("SQD0 has no focus areas of its own", () => {
    expect(find("sqd0").allowedFocusAreas).toEqual([]);
  });

  it("adds facilities areas to sqd3 only when asked", () => {
    expect(getFocusAreas("sqd3")).not.toContain("Cleanliness");
    expect(getFocusAreas("sqd3", true)).toContain("Cleanliness");
  });

  it("covers every SQD1-8 and CC measure", () => {
    for (const id of [
      "sqd1",
      "sqd2",
      "sqd3",
      "sqd4",
      "sqd5",
      "sqd6",
      "sqd7",
      "sqd8",
      "cc_awareness",
      "cc_visibility",
      "cc_helpfulness",
    ]) {
      expect(RECOMMENDATION_FRAMEWORK[id]).toBeDefined();
    }
  });
});

describe("gap rule", () => {
  it("does not fire on the sample (gap 7.65 < 10)", () => {
    expect(result.gapInsight).toBeNull();
  });

  it("fires when SQD0 is 10+ points below the pooled score", () => {
    const r = computeFindings({
      ...stats,
      sqd1_8_overall_score: 80,
    }); // gap 13.33

    expect(r.gapInsight?.gap).toBeCloseTo(13.33, 1);
  });

  it("does not fire when SQD0 is higher than the pooled score", () => {
    const r = computeFindings({
      ...stats,
      sqd1_8_overall_score: 50,
    });

    expect(r.gapInsight).toBeNull();
  });

  it("does not fire when SQD0 has too few eligible answers", () => {
    const sqd = stats.sqd.map((r) =>
      r.dim === "sqd0" ? { ...r, not_applicable: 8 } : r,
    );
    const r = computeFindings({
      ...stats,
      sqd,
      sqd1_8_overall_score: 95,
    });

    expect(r.gapInsight).toBeNull();
  });
});
