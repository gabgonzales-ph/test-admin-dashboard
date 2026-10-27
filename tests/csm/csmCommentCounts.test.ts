import { describe, it, expect } from "vitest";
import { mergeCommentCounts } from "@/backend/utils/csm/csmCommentCounts";


const row = (theme: string, sentiment: string, n: number | string) => ({ theme, sentiment, n });

describe("mergeCommentCounts", () => {
  it("attaches the same mixed comment's themes to different SQDs with their own sentiment", () => {
    const c = mergeCommentCounts([row("staff_courtesy", "positive", 1), row("waiting_time", "negative", 1)]);
    expect(c.bySqd.sqd7).toMatchObject({ positive: 1, negative: 0, total: 1 });
    expect(c.bySqd.sqd1).toMatchObject({ positive: 0, negative: 1, total: 1 });
  });

  it("adds staff_courtesy and staff_slow together under SQD7", () => {
    const c = mergeCommentCounts([
      row("staff_courtesy", "positive", 3),
      row("staff_slow", "negative", 2),
      row("staff_slow", "neutral", 1),
    ]);
    expect(c.bySqd.sqd7).toMatchObject({ positive: 3, negative: 2, neutral: 1, total: 6 });
    expect(c.bySqd.sqd7.themes.map((t) => t.theme)).toEqual(["staff_courtesy", "staff_slow"]);
  });

  it("flags facilities-only SQD3 as relatedOnly", () => {
    const c = mergeCommentCounts([row("physical_facilities", "negative", 2)]);
    expect(c.bySqd.sqd3.relatedOnly).toBe(true);
  });

  it("clears relatedOnly when process comments also contribute to SQD3", () => {
    const c = mergeCommentCounts([row("physical_facilities", "negative", 2), row("complicated_process", "negative", 1)]);
    expect(c.bySqd.sqd3.relatedOnly).toBe(false);
    expect(c.bySqd.sqd3.negative).toBe(3);
  });

  it("keeps process-only SQD3 as not relatedOnly", () => {
    const c = mergeCommentCounts([row("complicated_process", "negative", 1)]);
    expect(c.bySqd.sqd3.relatedOnly).toBe(false);
  });

  it("puts online_system and other in unlinked, not in any SQD", () => {
    const c = mergeCommentCounts([row("online_system", "negative", 2), row("other", "neutral", 1)]);
    expect(c.bySqd).toEqual({});
    expect(c.unlinked.map((t) => t.theme)).toEqual(["online_system", "other"]);
  });

  it("counts neutral in totals", () => {
    const c = mergeCommentCounts([row("fees_costs", "neutral", 4)]);
    expect(c.bySqd.sqd5).toMatchObject({ neutral: 4, positive: 0, negative: 0, total: 4 });
  });

  it("returns empty structures for null, undefined and empty input", () => {
    for (const input of [null, undefined, []]) {
      expect(mergeCommentCounts(input)).toEqual({ bySqd: {}, unlinked: [] });
    }
  });

  it("accepts bigint counts arriving as strings", () => {
    expect(mergeCommentCounts([row("waiting_time", "negative", "5")]).bySqd.sqd1.negative).toBe(5);
  });

  it("ignores unknown themes, unknown sentiments and non-positive counts", () => {
    const c = mergeCommentCounts([
      row("parking", "negative", 3),
      row("waiting_time", "mixed", 3),
      row("waiting_time", "negative", 0),
      row("waiting_time", "negative", "abc"),
    ]);
    expect(c).toEqual({ bySqd: {}, unlinked: [] });
  });

  it("does not depend on row order", () => {
    const a = [row("staff_slow", "negative", 1), row("staff_courtesy", "positive", 1)];
    expect(mergeCommentCounts(a)).toEqual(mergeCommentCounts([...a].reverse()));
  });

  it("omits SQDs with no comments", () => {
    expect(mergeCommentCounts([row("waiting_time", "negative", 1)]).bySqd.sqd2).toBeUndefined();
  });
});

