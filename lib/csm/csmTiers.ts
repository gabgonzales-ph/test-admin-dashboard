// lib/csm/csmTiers.ts
export type Tier =
  | "Outstanding"
  | "Very Satisfactory"
  | "Satisfactory"
  | "Fair"
  | "Poor";

export type Priority = "Strength" | "Monitor" | "Medium" | "High";

// Lower bound inclusive, classified from the UNROUNDED score.
export function getTier(score: number): Tier {
  if (score >= 95) return "Outstanding";
  if (score >= 90) return "Very Satisfactory";
  if (score >= 80) return "Satisfactory";
  if (score >= 60) return "Fair";
  return "Poor";
}

export const TIER_PRIORITY: Record<Tier, Priority> = {
  Outstanding: "Strength",
  "Very Satisfactory": "Monitor",
  Satisfactory: "Medium",
  Fair: "High",
  Poor: "High",
};

export const getPriority = (tier: Tier): Priority => TIER_PRIORITY[tier];

export const GAP_MARGIN = 10; // provisional, pending ARTA focal person

