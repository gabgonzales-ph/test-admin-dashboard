import { describe, it, expect } from "vitest";
import { serviceReviewText } from "@/lib/csm/csmServiceReview";
import type { ServiceReviewItem } from "@/backend/types/csm/csmInsights";

const svc = (over: Partial<ServiceReviewItem>): ServiceReviewItem => ({
  id: "svc:B", kind: "service", label: "Service B", score: 50, tier: "Poor", priority: "High",
  nEligible: 4, nNegative: 0, nNeutral: 0, lowSample: false, verySmallSample: true,
  rankAmongSqd: null, allowedFocusAreas: [], timesAvailed: 5, ...over,
});

describe("serviceReviewText", () => {
  it("says 'based on only N answers' for very small samples", () => {
    expect(serviceReviewText(svc({}), [])).toContain("based on only 4 answers");
  });
  it("states the answer count otherwise", () => {
    const t = serviceReviewText(svc({ verySmallSample: false, nEligible: 12 }), []);
    expect(t).toContain("from 12 answers");
    expect(t).not.toContain("only");
  });
  it("names the weakest dimensions", () => {
    expect(serviceReviewText(svc({}), ["Reliability", "Assurance"])).toContain("Reliability and Assurance");
  });
});