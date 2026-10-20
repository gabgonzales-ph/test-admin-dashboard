import { describe, it, expect } from "vitest";
import { resolveInsightsRange, retryAfterSeconds } from "@/backend/utils/csm/csmInsightsGuards";

describe("resolveInsightsRange", () => {
  it("defaults to the full current year", () => {
    expect(resolveInsightsRange(undefined, undefined, 2026)).toEqual({ ok: true, from: "2026-01-01", to: "2026-12-31" });
  });
  it("accepts a month inside the year", () => {
    expect(resolveInsightsRange("2026-03-01", "2026-03-31", 2026).ok).toBe(true);
  });
  it("rejects a previous year (archive)", () => {
    expect(resolveInsightsRange("2025-01-01", "2025-12-31", 2026).ok).toBe(false);
  });
  it("rejects a range that crosses years", () => {
    expect(resolveInsightsRange("2025-12-01", "2026-01-31", 2026).ok).toBe(false);
  });
  it("rejects start after end", () => {
    expect(resolveInsightsRange("2026-05-10", "2026-05-01", 2026).ok).toBe(false);
  });
});

describe("retryAfterSeconds", () => {
  const now = 1_000_000;
  it("counts down inside the window", () => {
    expect(retryAfterSeconds(new Date(now - 10_000).toISOString(), now)).toBe(20);
  });
  it("is 0 at and after the window", () => {
    expect(retryAfterSeconds(new Date(now - 30_000).toISOString(), now)).toBe(0);
    expect(retryAfterSeconds(new Date(now - 45_000).toISOString(), now)).toBe(0);
  });
});