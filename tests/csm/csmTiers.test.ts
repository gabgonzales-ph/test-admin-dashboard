// tests/csmTiers.test.ts
import { describe, it, expect } from "vitest";
import { getTier } from "@/lib/csm/csmTiers";

describe("getTier", () => {
  it("uses inclusive lower bounds", () => {
    expect(getTier(95)).toBe("Outstanding");
    expect(getTier(94.999)).toBe("Very Satisfactory");
    expect(getTier(90)).toBe("Very Satisfactory");
    expect(getTier(80)).toBe("Satisfactory");
    expect(getTier(79.999)).toBe("Fair");
    expect(getTier(60)).toBe("Fair");
    expect(getTier(59.999)).toBe("Poor");
  });
});