import { describe, it, expect } from "vitest";
import { validateOutput } from "@/backend/utils/csm/csmInsightsValidator";

const f = (id: string, label: string, kind: string, score: number, tier: string, over: any = {}) => ({
  id, label, kind, score, tier, priority: "Medium", nEligible: 20, rankAmongSqd: null,
  verySmallSample: false, allowedFocusAreas: [], ...over,
});
const SVC = "Technical Assistance on Bookkeeping and Records Management";

const pkg: any = {
  totalResponses: 40,
  findings: [
    f("sqd0", "Overall Satisfaction", "sqd0", 88, "Satisfactory"),
    f("sqd1", "Responsiveness", "sqd", 70, "Fair", { priority: "High", allowedFocusAreas: ["Queue handling"] }),
    f("sqd2", "Reliability", "sqd", 96, "Outstanding"),
    f("cc_awareness", "CC Awareness", "cc", 95, "Outstanding"),
    f("svc:a", SVC, "service", 100, "Outstanding", { nEligible: 6 }),
  ],
  highlights: { overallId: "sqd0", lowest: ["sqd1", "cc_awareness"], highest: "sqd2" },
};

const withSummary = (summary: string) => ({
  summary,
  insights: [
    { text: "Responsiveness is the lowest rated dimension.", findingIds: ["sqd1"] },
    { text: "Reliability is a practice to keep.", findingIds: ["sqd2"] },
    { text: "CC Awareness is a practice to keep.", findingIds: ["cc_awareness"] },
  ],
  suggestions: [{
    findingId: "sqd1",
    text: "Responsiveness is Fair at 70%. A good place to start is reviewing queue handling.",
    focusAreasUsed: ["Queue handling"],
  }],
});
const errs = (s: string) => validateOutput(withSummary(s), pkg).errors.filter((e) => e.startsWith("summary"));

const GOOD =
  "Overall Satisfaction is 88% (Satisfactory) across 40 responses. Responsiveness is the weakest at 70% (Fair). Reliability is strongest at 96% (Outstanding).";

describe("summary quality", () => {
  it("accepts a summary that covers overall, weakest and strongest", () => {
    expect(errs(GOOD)).toEqual([]);
  });

  it("rejects attempt 1: an introduction with no results", () => {
    const e = errs("This report covers the client satisfaction measurements for the city government office. Findings include ratings across multiple service dimensions and Citizen's Charter indicators.");
    expect(e.some((x) => x.includes("describe the report"))).toBe(true);
    expect(e.some((x) => x.includes("cite at least one"))).toBe(true);
    expect(e.some((x) => x.includes("lowest-scoring"))).toBe(true);
  });

  it("rejects attempt 2: services named, weakest item missing, too long", () => {
    const e = errs(`This report presents the client satisfaction measurement results. CC Awareness achieved a score of 95% under the Outstanding tier. ${SVC} scored 100% under the Outstanding tier. Another service scored 100% under the Outstanding tier.`);
    expect(e.some((x) => x.includes("do not name services"))).toBe(true);
    expect(e.some((x) => x.includes("lowest-scoring"))).toBe(true);
    expect(e.some((x) => x.includes("at most 3 sentences"))).toBe(true);
  });

  it("requires the overall score when overall is rated", () => {
    expect(errs("Responsiveness is the weakest at 70% (Fair). Reliability is strongest at 96% (Outstanding).")
      .some((x) => x.includes("overall satisfaction score"))).toBe(true);
  });

  it("rejects more than 3 sentences", () => {
    expect(errs(GOOD + " Reliability is 96%.").some((x) => x.includes("at most 3"))).toBe(true);
  });

  it("skips highlight checks when the package has none", () => {
    const { highlights, ...old } = pkg;
    const out = validateOutput(withSummary("Responsiveness is 70% (Fair) across 40 responses."), old as any);
    expect(out.errors.filter((e) => e.startsWith("summary"))).toEqual([]);
  });
});

