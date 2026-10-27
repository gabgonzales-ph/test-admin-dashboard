import { describe, it, expect } from "vitest";
import { validateClassification } from "@/backend/utils/csm/csmCommentValidator";
import { MAX_SUGGESTION_CHARS } from "@/backend/types/csm/csmComments";

// A valid base item; each test overrides one field.
const item = (over: Record<string, unknown> = {}) => ({
  id: 1,
  sentiment: "negative",
  themes: [{ theme: "waiting_time", sentiment: "negative" }],
  has_suggestion: false,
  suggestion_text: null,
  ...over,
});

const run = (output: unknown, ids = [1]) => validateClassification(ids, output);
const errorsOf = (output: unknown, ids = [1]) => run(output, ids).failed[0]?.errors ?? [];

describe("id matching", () => {
  it("accepts an exact id match", () => {
    const r = run([item()]);
    expect(r.valid).toHaveLength(1);
    expect(r.failed).toHaveLength(0);
  });

  it("fails an id missing from the output", () => {
    const r = run([item({ id: 1 })], [1, 2]);
    expect(r.valid.map((v) => v.id)).toEqual([1]);
    expect(r.failed).toEqual([{ id: 2, errors: ["id missing in output"] }]);
  });

  it("fails an id duplicated in the output", () => {
    const r = run([item(), item()]);
    expect(r.valid).toHaveLength(0);
    expect(r.failed[0].errors).toEqual(["id duplicated in output"]);
  });

  it("ignores invented ids and never stores them", () => {
    const r = run([item(), item({ id: 99 })]);
    expect(r.valid.map((v) => v.id)).toEqual([1]);
    expect(r.failed).toHaveLength(0);
  });

  it("treats null, non-array and empty output as every id missing", () => {
    for (const bad of [null, undefined, {}, "oops", []]) {
      const r = run(bad, [1, 2]);
      expect(r.valid).toHaveLength(0);
      expect(r.failed.map((f) => f.id)).toEqual([1, 2]);
    }
  });

  it("keeps good items when a sibling fails (per-item validation)", () => {
    const r = run([item({ id: 1 }), item({ id: 2, sentiment: "bogus" })], [1, 2]);
    expect(r.valid.map((v) => v.id)).toEqual([1]);
    expect(r.failed.map((f) => f.id)).toEqual([2]);
  });
});

describe("sentiment enums", () => {
  it("rejects a comment sentiment outside the enum", () => {
    expect(errorsOf([item({ sentiment: "angry" })])).toContain("sentiment not in enum");
  });

  it("rejects mixed or unknown per-theme sentiment", () => {
    const e1 = errorsOf([item({ themes: [{ theme: "waiting_time", sentiment: "mixed" }] })]);
    const e2 = errorsOf([item({ themes: [{ theme: "waiting_time", sentiment: "meh" }] })]);
    expect(e1.some((e) => e.startsWith("bad theme sentiment"))).toBe(true);
    expect(e2.some((e) => e.startsWith("bad theme sentiment"))).toBe(true);
  });
});

describe("themes", () => {
  it("rejects a theme not on the list", () => {
    const e = errorsOf([item({ themes: [{ theme: "parking", sentiment: "negative" }] })]);
    expect(e).toContain("unknown theme parking");
  });

  it("rejects more than 3 themes", () => {
    const themes = ["waiting_time", "fees_costs", "staff_slow", "hard_to_find_info"]
      .map((theme) => ({ theme, sentiment: "negative" }));
    expect(errorsOf([item({ themes })])).toContain("more than 3 themes");
  });

  it("accepts exactly 3 themes", () => {
    const themes = ["waiting_time", "fees_costs", "staff_slow"]
      .map((theme) => ({ theme, sentiment: "negative" }));
    expect(run([item({ themes })]).valid).toHaveLength(1);
  });

  it("rejects a duplicate theme in one comment", () => {
    const themes = [
      { theme: "waiting_time", sentiment: "negative" },
      { theme: "waiting_time", sentiment: "negative" },
    ];
    expect(errorsOf([item({ themes })])).toContain("duplicate theme waiting_time");
  });

  it("rejects zero themes and a missing themes field", () => {
    expect(errorsOf([item({ themes: [] })])).toContain("no themes (use 'other')");
    expect(errorsOf([item({ themes: undefined })])).toContain("no themes (use 'other')");
  });
});

describe("sentiment consistency with themes", () => {
  const pos = { theme: "staff_courtesy", sentiment: "positive" };
  const neg = { theme: "waiting_time", sentiment: "negative" };
  const neu = { theme: "other", sentiment: "neutral" };

  it("rejects mixed without both a positive and a negative theme", () => {
    expect(errorsOf([item({ sentiment: "mixed", themes: [neg] })]))
      .toContain("mixed needs a positive and a negative theme");
    expect(errorsOf([item({ sentiment: "mixed", themes: [pos] })]))
      .toContain("mixed needs a positive and a negative theme");
  });

  it("rejects positive with a negative theme", () => {
    expect(errorsOf([item({ sentiment: "positive", themes: [pos, neg] })]))
      .toContain("positive conflicts with themes");
  });

  it("rejects negative with a positive theme", () => {
    expect(errorsOf([item({ sentiment: "negative", themes: [pos, neg] })]))
      .toContain("negative conflicts with themes");
  });

  it("rejects neutral when any theme is positive or negative", () => {
    expect(errorsOf([item({ sentiment: "neutral", themes: [neg] })]))
      .toContain("neutral conflicts with themes");
  });

  it("accepts each consistent combination", () => {
    expect(run([item({ sentiment: "positive", themes: [pos] })]).valid).toHaveLength(1);
    expect(run([item({ sentiment: "negative", themes: [neg] })]).valid).toHaveLength(1);
    expect(run([item({ sentiment: "neutral", themes: [neu] })]).valid).toHaveLength(1);
    expect(run([item({ sentiment: "mixed", themes: [pos, neg] })]).valid).toHaveLength(1);
  });
});

describe("suggestions", () => {
  it("rejects suggestion_text while has_suggestion is false", () => {
    expect(errorsOf([item({ has_suggestion: false, suggestion_text: "Add seats." })]))
      .toContain("suggestion_text present while has_suggestion is false");
  });

  it("rejects has_suggestion true with empty, blank or null text", () => {
    for (const text of ["", "   ", null]) {
      expect(errorsOf([item({ has_suggestion: true, suggestion_text: text })]))
        .toContain("has_suggestion true but text empty");
    }
  });

  it("rejects a non-boolean has_suggestion", () => {
    expect(errorsOf([item({ has_suggestion: "yes" })]))
      .toContain("has_suggestion must be boolean");
  });

  it("enforces the length cap exactly", () => {
    const ok = "a".repeat(MAX_SUGGESTION_CHARS);
    const tooLong = "a".repeat(MAX_SUGGESTION_CHARS + 1);
    expect(run([item({ has_suggestion: true, suggestion_text: ok })]).valid).toHaveLength(1);
    expect(errorsOf([item({ has_suggestion: true, suggestion_text: tooLong })]))
      .toContain(`suggestion over ${MAX_SUGGESTION_CHARS} chars`);
  });

  it("trims the stored suggestion and nulls it when there is none", () => {
    const withText = run([item({ has_suggestion: true, suggestion_text: "  Add more seats.  " })]);
    expect(withText.valid[0].suggestion_text).toBe("Add more seats.");
    const without = run([item()]);
    expect(without.valid[0].suggestion_text).toBeNull();
  });
});

describe("valid real-world examples", () => {
  it("accepts the Taglish mixed example", () => {
    const r = run([item({
      sentiment: "mixed",
      themes: [
        { theme: "staff_courtesy", sentiment: "positive" },
        { theme: "waiting_time", sentiment: "negative" },
      ],
    })]);
    expect(r.valid).toHaveLength(1);
    expect(r.valid[0].themes).toHaveLength(2);
  });

  it("accepts a neutral comment filed under 'other'", () => {
    const r = run([item({
      sentiment: "neutral",
      themes: [{ theme: "other", sentiment: "neutral" }],
    })]);
    expect(r.valid).toHaveLength(1);
  });

  it("accepts a negative comment with a suggestion", () => {
    const r = run([item({
      themes: [{ theme: "physical_facilities", sentiment: "negative" }],
      has_suggestion: true,
      suggestion_text: "Add more seats in the waiting area.",
    })]);
    expect(r.valid[0].suggestion_text).toBe("Add more seats in the waiting area.");
  });
});