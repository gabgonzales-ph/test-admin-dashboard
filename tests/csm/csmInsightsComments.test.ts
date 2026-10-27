import { describe, it, expect } from "vitest";
import { validateOutput } from "@/backend/utils/csm/csmInsightsValidator";

const pkg = (over: { noComments?: boolean } = {}): any => ({
  totalResponses: 40,
  findings: [
    {
      id: "sqd1", label: "Responsiveness", kind: "sqd",
      score: 72.5, tier: "Fair", priority: "High",
      nEligible: 30, rankAmongSqd: 1, verySmallSample: false,
      allowedFocusAreas: ["Turnaround vs. the Citizen's Charter time"],
      ...(over.noComments ? {} : {
        comments: { positive: 0, negative: 4, neutral: 1, total: 5,
          themes: ["waiting time and delays"], relatedOnly: false },
      }),
    },
    {
      id: "sqd3", label: "Access and Facilities", kind: "sqd",
      score: 85, tier: "Satisfactory", priority: "Medium",
      nEligible: 28, rankAmongSqd: 2, verySmallSample: false,
      allowedFocusAreas: ["Seating"],
      ...(over.noComments ? {} : {
        comments: { positive: 0, negative: 2, neutral: 0, total: 2,
          themes: ["physical facilities"], relatedOnly: true },
      }),
    },
  ],
});

// A fully valid output; tests override one piece of text.
const output = (over: { s1?: string; ins2?: string } = {}) => ({
  summary: "Responsiveness is Fair at 72.5% and Access and Facilities is Satisfactory at 85%.",
  insights: [
    { text: over.ins2 ?? "Responsiveness is the lowest rated dimension.", findingIds: ["sqd1"] },
    { text: "Access and Facilities is rated higher than Responsiveness.", findingIds: ["sqd3"] },
    { text: "Both dimensions have enough answers to be rated.", findingIds: ["sqd1", "sqd3"] },
  ],
  suggestions: [
    {
      findingId: "sqd1",
      text: over.s1 ?? "Responsiveness is Fair at 72.5%. Review turnaround vs. the Citizen's Charter time.",
      focusAreasUsed: ["Turnaround vs. the Citizen's Charter time"],
    },
    {
      findingId: "sqd3",
      text: "Access and Facilities is Satisfactory at 85%. Review seating.",
      focusAreasUsed: ["Seating"],
    },
  ],
});

const errs = (o: unknown, p = pkg()) => validateOutput(o, p).errors;

describe("comment counts in generated text", () => {
  it("baseline output is valid", () => {
    expect(validateOutput(output(), pkg())).toEqual({ ok: true, errors: [] });
  });

  it("accepts a comment count that is in the package", () => {
    const o = output({ ins2: "Responsiveness has 4 negative mentions about waiting time." });
    expect(validateOutput(o, pkg()).ok).toBe(true);
  });

  it("accepts the comment total and neutral count", () => {
    const o = output({ ins2: "Responsiveness has 5 mentions in total, 1 of them neutral." });
    expect(validateOutput(o, pkg()).ok).toBe(true);
  });

  it("rejects a comment count that is not in the package", () => {
    const o = output({ ins2: "Responsiveness has 9 negative mentions." });
    expect(errs(o).some((e) => e.includes("the number 9"))).toBe(true);
  });

  it("rejects the same count when the package has no comments", () => {
    const o = output({ ins2: "Responsiveness has 4 negative mentions." });
    expect(errs(o, pkg({ noComments: true })).some((e) => e.includes("the number 4"))).toBe(true);
  });
});

describe("relatedOnly wording (SQD3 facilities)", () => {
  const withIns = (text: string) => ({
    ...output(),
    insights: [
      { text: "Responsiveness is the lowest rated dimension.", findingIds: ["sqd1"] },
      { text, findingIds: ["sqd3"] },
      { text: "Both dimensions have enough answers to be rated.", findingIds: ["sqd1", "sqd3"] },
    ],
  });

  it.each(["because", "explains", "caused", "due to", "result of"])(
    "rejects causal wording (%s) for a relatedOnly finding",
    (w) => {
      const o = withIns(`Access and Facilities has 2 facilities mentions ${w} the score.`);
      expect(errs(o).some((e) => e.includes("only related to the score"))).toBe(true);
    },
  );

  it("accepts 'related to' wording", () => {
    const o = withIns("Access and Facilities has 2 mentions related to physical facilities.");
    expect(validateOutput(o, pkg()).ok).toBe(true);
  });

  it("does not apply the causal check when relatedOnly is false", () => {
    const o = output({ ins2: "Responsiveness is low, and 4 mentions point to waiting time because of queues." });
    expect(errs(o).some((e) => e.includes("only related to the score"))).toBe(false);
  });

  it("does not flag causal words in text about other findings", () => {
    const o = output({ ins2: "Responsiveness is low because of the score gap." });
    expect(errs(o).some((e) => e.includes("only related to the score"))).toBe(false);
  });
});

describe("packages without comments", () => {
  it("behaves as before: a valid output stays valid", () => {
    expect(validateOutput(output(), pkg({ noComments: true })).ok).toBe(true);
  });
});