import { describe, it, expect } from "vitest";
import { buildPackage } from "@/backend/utils/csm/csmInsightsPackage";
import { mergeCommentCounts } from "@/backend/utils/csm/csmCommentCounts";

const finding = (id: string, kind: string, over: Record<string, unknown> = {}) => ({
  id, kind, label: id, score: 70.123, tier: "Fair", priority: "High",
  nEligible: 20, rankAmongSqd: null, verySmallSample: false,
  allowedFocusAreas: ["x"], ...over,
});

const result = (): any => ({
  totalResponses: 30,
  findings: [
    finding("sqd1", "sqd"),
    finding("sqd2", "sqd"),
    finding("cc_visibility", "cc"),
    finding("svc:Permit", "service"),
  ],
});

const row = (theme: string, sentiment: string, n: number) => ({ theme, sentiment, n });

describe("buildPackage comments", () => {
  it("has no comments key anywhere when no counts are passed", () => {
    const p = buildPackage(result());
    expect(p.findings.every((f) => !("comments" in f))).toBe(true);
  });

  it("has no comments key when counts are empty", () => {
    const p = buildPackage(result(), mergeCommentCounts([]));
    expect(p.findings.every((f) => !("comments" in f))).toBe(true);
  });

  it("attaches comments only to SQD findings that have mentions", () => {
    const counts = mergeCommentCounts([row("waiting_time", "negative", 3)]);
    const p = buildPackage(result(), counts);
    const by = Object.fromEntries(p.findings.map((f) => [f.id, f]));
    expect(by.sqd1.comments).toMatchObject({ negative: 3, total: 3, relatedOnly: false });
    expect(by.sqd2.comments).toBeUndefined();
    expect(by.cc_visibility.comments).toBeUndefined();
    expect(by["svc:Permit"].comments).toBeUndefined();
  });

  it("never attaches unlinked themes to any finding", () => {
    const counts = mergeCommentCounts([row("online_system", "negative", 5), row("other", "neutral", 2)]);
    const p = buildPackage(result(), counts);
    expect(p.findings.every((f) => !("comments" in f))).toBe(true);
  });

  it("uses plain-English theme names, not slugs", () => {
    const counts = mergeCommentCounts([row("waiting_time", "negative", 1)]);
    const p = buildPackage(result(), counts);
    expect(p.findings[0].comments!.themes).toEqual(["waiting time and delays"]);
  });

  it("only exposes the allowed comment keys (no free text)", () => {
    const counts = mergeCommentCounts([row("waiting_time", "negative", 1)]);
    const p = buildPackage(result(), counts);
    expect(Object.keys(p.findings[0].comments!).sort())
      .toEqual(["negative", "neutral", "positive", "relatedOnly", "themes", "total"]);
  });

  it("still rounds scores to 2 decimals", () => {
    expect(buildPackage(result()).findings[0].score).toBe(70.12);
  });
});

