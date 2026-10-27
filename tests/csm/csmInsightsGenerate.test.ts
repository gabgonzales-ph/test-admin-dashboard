import { describe, it, expect, vi } from "vitest";
import { generateInsights } from "@/backend/utils/csm/csmInsightsGenerate";
import { buildPackage } from "@/backend/utils/csm/csmInsightsPackage";
import { validateOutput } from "@/backend/utils/csm/csmInsightsValidator";
import type { Finding, InsightsResult, ModelOutput } from "@/backend/types/csm/csmInsights";
import { mergeCommentCounts } from "@/backend/utils/csm/csmCommentCounts";

const counts = mergeCommentCounts([{ theme: "waiting_time", sentiment: "negative", n: 4 }]);

const mk = (
  id: string, label: string, kind: Finding["kind"], score: number,
  tier: Finding["tier"], priority: Finding["priority"], nEligible: number,
  rank: number | null, areas: string[],
): Finding => ({
  id, label, kind, score, tier, priority, nEligible, nNegative: 0, nNeutral: 0,
  lowSample: false, verySmallSample: false, rankAmongSqd: rank, allowedFocusAreas: areas,
});

const result: InsightsResult = {
  enoughResponses: true,
  totalResponses: 10,
  findings: [
    mk("cc_visibility", "CC Visibility", "cc", 42.857142, "Poor", "High", 7, null, ["Size and readability"]),
    mk("sqd2", "Reliability", "sqd", 60, "Fair", "High", 10, 1, ["Consistency among staff members"]),
    mk("sqd1", "Responsiveness", "sqd", 80, "Satisfactory", "Medium", 10, 2, ["Queue handling"]),
  ],
  notEnoughData: [], highPriority: [], moreFindings: [],
  servicesToReview: { highVolumeLowRating: [], lowVolumeLowRating: [] },
  gapInsight: null,
};

const good: ModelOutput = {
  summary: "Based on 10 responses, CC Visibility is the weakest area at 42.86% (Poor).",
  insights: [
    { text: "CC Visibility scored 42.86% (Poor).", findingIds: ["cc_visibility"] },
    { text: "Reliability scored 60% (Fair).", findingIds: ["sqd2"] },
    { text: "Responsiveness scored 80% (Satisfactory).", findingIds: ["sqd1"] },
  ],
  suggestions: [
    { findingId: "cc_visibility", text: "CC Visibility scored 42.86% (Poor). Review size and readability.", focusAreasUsed: ["Size and readability"] },
    { findingId: "sqd2", text: "Reliability scored 60% (Fair). Review consistency among staff members.", focusAreasUsed: ["Consistency among staff members"] },
    { findingId: "sqd1", text: "Responsiveness scored 80% (Satisfactory). Review queue handling.", focusAreasUsed: ["Queue handling"] },
  ],
};
const bad = { summary: "", insights: [], suggestions: [] };

describe("generateInsights", () => {
  it("returns AI output when the first attempt validates", async () => {
    const fn = vi.fn().mockResolvedValue(good);
    const r = await generateInsights(result, fn);
    expect(r.source).toBe("ai");
    expect(r.attempts).toBe(1);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries once with the validation errors, then accepts a fixed answer", async () => {
    const fn = vi.fn().mockResolvedValueOnce(bad).mockResolvedValueOnce(good);
    const r = await generateInsights(result, fn);
    expect(r.source).toBe("ai");
    expect(r.attempts).toBe(2);
    expect(fn.mock.calls[0][1]).toBeUndefined();
    expect(fn.mock.calls[1][1]!.length).toBeGreaterThan(0);
  });

  it("falls back to the template after two invalid answers (never a third call)", async () => {
    const fn = vi.fn().mockResolvedValue(bad);
    const r = await generateInsights(result, fn);
    expect(r.source).toBe("template");
    expect(r.attempts).toBe(2);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(r.errors.length).toBeGreaterThan(0);
    expect(validateOutput(r.output, buildPackage(result)).ok).toBe(true);
  });

  it("falls back when Gemini throws twice, and retries without error text", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("503"));
    const r = await generateInsights(result, fn);
    expect(r.source).toBe("template");
    expect(r.errors[0]).toContain("503");
    expect(fn.mock.calls[1][1]).toBeUndefined();
  });

  it("recovers when the first call throws and the second succeeds", async () => {
    const fn = vi.fn().mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(good);
    expect((await generateInsights(result, fn)).source).toBe("ai");
  });

  it("strips fields the model was not asked for", async () => {
    const fn = vi.fn().mockResolvedValue({ ...good, priority: "Low", extra: 1 });
    const r = await generateInsights(result, fn);
    expect(Object.keys(r.output).sort()).toEqual(["insights", "suggestions", "summary"]);
  });

  it("passes the gap insight through", async () => {
    const gap = { sqd0: 60, pooled: 75, gap: 15 };
    const r = await generateInsights({ ...result, gapInsight: gap }, vi.fn().mockResolvedValue(good));
    expect(r.gapInsight).toEqual(gap);
  });

  it("makes no Gemini call when there are too few responses or no rated items", async () => {
    const fn = vi.fn();
    const a = await generateInsights({ ...result, enoughResponses: false }, fn);
    const b = await generateInsights({ ...result, findings: [] }, fn);
    expect(a.source).toBe("template");
    expect(b.attempts).toBe(0);
    expect(fn).not.toHaveBeenCalled();
  });

  it("passes comment counts to the model in the package", async () => {
    const fn = vi.fn().mockResolvedValue(good);
    await generateInsights(result, fn, counts);
    const pkg = fn.mock.calls[0][0];
    const sqd1 = pkg.findings.find((f: any) => f.id === "sqd1");
    expect(sqd1.comments).toMatchObject({ negative: 4, total: 4 });
    // Only SQD findings carry comments
    const cc = pkg.findings.find((f: any) => f.id === "cc_visibility");
    expect(cc.comments).toBeUndefined();
  });

  it("adds no comments to the package when no counts are passed", async () => {
    const fn = vi.fn().mockResolvedValue(good);
    await generateInsights(result, fn);
    expect(fn.mock.calls[0][0].findings.every((f: any) => !("comments" in f))).toBe(true);
  });

  it("accepts text that cites a comment count from the package", async () => {
    const withCount: ModelOutput = {
      ...good,
      insights: [
        { text: "Responsiveness has 4 negative mentions about waiting time.", findingIds: ["sqd1"] },
        good.insights[1],
        good.insights[2],
      ],
    };
    const fn = vi.fn().mockResolvedValue(withCount);
    const r = await generateInsights(result, fn, counts);
    expect(r.source).toBe("ai");
    expect(r.attempts).toBe(1);
  });

  it("retries when the model cites a comment count that is not in the package", async () => {
    const wrongCount: ModelOutput = {
      ...good,
      insights: [
        { text: "Responsiveness has 9 negative mentions.", findingIds: ["sqd1"] },
        good.insights[1],
        good.insights[2],
      ],
    };
    const fn = vi.fn().mockResolvedValueOnce(wrongCount).mockResolvedValueOnce(good);
    const r = await generateInsights(result, fn, counts);
    expect(r.source).toBe("ai");
    expect(r.attempts).toBe(2);
    expect(fn.mock.calls[1][1]!.some((e: string) => e.includes("the number 9"))).toBe(true);
  });

  it("validates the template fallback against a package that has comments", async () => {
    const fn = vi.fn().mockResolvedValue(bad);
    const r = await generateInsights(result, fn, counts);
    expect(r.source).toBe("template");
    expect(validateOutput(r.output, buildPackage(result, counts)).ok).toBe(true);

    
  });

  
});