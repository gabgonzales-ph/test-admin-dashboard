import { describe, it, expect } from "vitest";
import { redactContactDetails as r } from "@/lib/csm/csmRedact";

describe("redactContactDetails", () => {
  it("masks emails", () => {
    expect(r("Email me at juan@mail.com po")).toBe("Email me at [email] po");
  });

  it.each([
    "0917 123 4567",
    "09171234567",
    "+63 917-123-4567",
    "+63 (917) 123 4567",
    "(049) 562-1234",
    "562-1234",
    "0917.123.4567",
  ])("masks phone %s", (n) => {
    expect(r(`Tawag sa ${n} po`)).toBe("Tawag sa [phone] po");
  });

  it("masks a number glued to letters", () => {
    expect(r("cp09171234567po")).toContain("[phone]");
  });

  it.each([
    "I waited 3 weeks",
    "Room 204",
    "Nangyari noong 2026-10-23",
    "Noong 10-23-2026",
    "Control no. 2026-10-01-001",
    "SY 2026-2027",
    "Nagbayad ng 1,500 pesos",
    "From 8:00 - 10:00",
  ])("leaves %s alone", (text) => {
    expect(r(text)).toBe(text);
  });

  it("handles null and undefined", () => {
    expect(r(null)).toBeNull();
    expect(r(undefined)).toBeNull();
  });

  it("is idempotent (second pass changes nothing)", () => {
    const once = r("Call 0917 123 4567 or juan@mail.com")!;
    expect(r(once)).toBe(once);
  });

  it("masks several contacts in one comment", () => {
    expect(r("0917 123 4567 / (049) 562-1234 / a@b.ph"))
      .toBe("[phone] / [phone] / [email]");
  });
});