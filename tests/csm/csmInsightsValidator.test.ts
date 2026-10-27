import { describe, it, expect } from "vitest";
import { validateOutput } from "@/backend/utils/csm/csmInsightsValidator";
import { buildFallback } from "@/backend/utils/csm/csmInsightsFallback";
import type { InsightsPackage, ModelOutput } from "@/backend/types/csm/csmInsights";

const pkg: InsightsPackage = {
  totalResponses: 10,
  findings: [
    { id: "cc_visibility", label: "CC Visibility", kind: "cc", score: 42.86, tier: "Poor", priority: "High", nEligible: 7, rankAmongSqd: null, verySmallSample: false, allowedFocusAreas: ["Size and readability", "Availability of a digital copy"] },
    { id: "sqd2", label: "Reliability", kind: "sqd", score: 60, tier: "Fair", priority: "High", nEligible: 10, rankAmongSqd: 1, verySmallSample: false, allowedFocusAreas: ["Consistency among staff members", "Keeping the Citizen's Charter up to date"] },
    { id: "sqd1", label: "Responsiveness", kind: "sqd", score: 80, tier: "Satisfactory", priority: "Medium", nEligible: 10, rankAmongSqd: 3, verySmallSample: false, allowedFocusAreas: ["Queue handling"] },
    { id: "sqd4", label: "Communication", kind: "sqd", score: 90, tier: "Very Satisfactory", priority: "Monitor", nEligible: 10, rankAmongSqd: 6, verySmallSample: false, allowedFocusAreas: [] },
    { id: "svc:Service B", label: "Service B", kind: "service", score: 50, tier: "Poor", priority: "High", nEligible: 4, rankAmongSqd: null, verySmallSample: true, allowedFocusAreas: [] },
  ],
};

const good: ModelOutput = {
  summary: "Based on 10 responses, CC Visibility is the weakest area at 42.86% (Poor).",
  insights: [
    { text: "CC Visibility scored 42.86% (Poor), the lowest of the rated items.", findingIds: ["cc_visibility"] },
    { text: "Reliability scored 60% (Fair), the lowest among the service quality dimensions.", findingIds: ["sqd2"] },
    { text: "Service B scored 50% (Poor), based on only 4 answers.", findingIds: ["svc:Service B"] },
  ],
  suggestions: [
    { findingId: "cc_visibility", text: "CC Visibility scored 42.86% (Poor). Review size and readability of the Citizen's Charter.", focusAreasUsed: ["Size and readability"] },
    { findingId: "sqd2", text: "Reliability scored 60% (Fair). Review consistency among staff members.", focusAreasUsed: ["Consistency among staff members"] },
    { findingId: "sqd1", text: "Responsiveness scored 80% (Satisfactory). Review queue handling.", focusAreasUsed: ["Queue handling"] },
  ],
};

const withSuggestion = (i: number, patch: object): ModelOutput => ({
  ...good,
  suggestions: good.suggestions.map((s, j) => (j === i ? { ...s, ...patch } : s)),
});
const errs = (o: unknown) => validateOutput(o, pkg).errors.join(" | ");

describe("validateOutput", () => {
  it("accepts a correct output", () => {
    expect(validateOutput(good, pkg)).toEqual({ ok: true, errors: [] });
  });

  it("rejects non-objects and malformed shapes", () => {
    expect(validateOutput(null, pkg).ok).toBe(false);
    expect(validateOutput("text", pkg).ok).toBe(false);
    expect(errs({ ...good, insights: good.insights.slice(0, 2) })).toContain("3 to 5");
  });

  it("rejects a number that is not in the findings", () => {
    expect(errs({ ...good, summary: "Based on 10 responses, CC Visibility is at 47% (Poor)." })).toContain("47");
  });

  it("accepts rounded forms of a real score", () => {
    const o = { ...good, summary: "Based on 10 responses, CC Visibility is at 43% (Poor)." };
    expect(validateOutput(o, pkg).ok).toBe(true);
  });

  it("ignores digits inside labels and SQD/CC codes", () => {
    const o = { ...good, summary: "Based on 10 responses, SQD2 and CC1 need a closer look at 60%." };
    expect(validateOutput(o, pkg).ok).toBe(true);
  });

  it("rejects an unknown findingId", () => {
    const o = { ...good, insights: [{ text: "x", findingIds: ["sqd9"] }, ...good.insights.slice(1)] };
    expect(errs(o)).toContain('unknown findingId "sqd9"');
  });

  it("rejects a suggestion for an item with no focus areas (Monitor, service)", () => {
    const sqd4 = { findingId: "sqd4", text: "Communication scored 90% (Very Satisfactory).", focusAreasUsed: ["x"] };
    expect(errs({ ...good, suggestions: [...good.suggestions, sqd4] })).toContain("not eligible");
    const svc = { findingId: "svc:Service B", text: "Service B scored 50% (Poor), based on only 4 answers.", focusAreasUsed: ["x"] };
    expect(errs({ ...good, suggestions: [...good.suggestions, svc] })).toContain("not eligible");
  });

  it("rejects a focus area that is not on the item's list", () => {
    expect(errs(withSuggestion(0, { focusAreasUsed: ["Hire more staff"] }))).toContain("not allowed");
  });

  it("requires the exact 'based on only N answers' phrase for very small samples", () => {
    const o = { ...good, insights: [good.insights[0], good.insights[1], { text: "Service B scored 50% (Poor).", findingIds: ["svc:Service B"] }] };
    expect(errs(o)).toContain("based on only 4 answers");
  });

  it("accepts a very-small-sample service in an insight when the phrase is present", () => {
    // `good` already carries Service B with the phrase in its third insight
    expect(validateOutput(good, pkg).ok).toBe(true);
  });

  it("rejects naming a service in the summary, even with the phrase", () => {
    const o = { ...good, summary: "Based on 10 responses, Service B is Poor at 50%, based on only 4 answers." };
    expect(errs(o)).toContain("do not name services");
  });

  it("rejects a suggestion that changes the tier", () => {
    expect(errs(withSuggestion(0, { text: "CC Visibility scored 42.86% (Fair). Review size and readability." }))).toContain('mentions the tier "Fair"');
  });

  it("does not confuse 'Very Satisfactory' with 'Satisfactory'", () => {
    const o = withSuggestion(2, { text: "Responsiveness scored 80% (Very Satisfactory). Review queue handling." });
    expect(errs(o)).toContain('mentions the tier "Very Satisfactory"');
  });

  it("requires the score and tier to be cited", () => {
    expect(errs(withSuggestion(1, { text: "Reliability needs attention. Review consistency." }))).toMatch(/must state the tier/);
    expect(errs(withSuggestion(1, { text: "Reliability is Fair. Review consistency." }))).toMatch(/must state the score 60/);
  });

  it("requires a suggestion for every eligible item", () => {
    const o = { ...good, suggestions: good.suggestions.slice(0, 2) };
    expect(errs(o)).toContain('Missing a suggestion for "Responsiveness"');
  });

  it("rejects duplicate suggestions for one item", () => {
    const o = { ...good, suggestions: [...good.suggestions, good.suggestions[0]] };
    expect(errs(o)).toContain("more than one suggestion");
  });
});

describe("buildFallback", () => {
  it("produces output that passes its own validator", () => {
    const fb = buildFallback(pkg);
    expect(validateOutput(fb, pkg)).toEqual({ ok: true, errors: [] });
  });

  it("never mentions services in the narrative", () => {
    const fb = buildFallback(pkg);
    expect(JSON.stringify(fb)).not.toContain("Service B");
  });
});