// backend/config/csm/csmRecommendations.ts
// Source: Recommendation_Framework.docx, Parts B and C.
// Focus areas were derived by the researchers, not by ARTA. They still need
// review by the city's ARTA focal person before the framework is final.

import type { Theme } from "@/backend/types/csm/csmComments";

export interface FrameworkEntry {
  focusAreas: string[];
}

export const FRAMEWORK_STATUS = { reviewed: false } as const;



export const RECOMMENDATION_FRAMEWORK: Record<string, FrameworkEntry> = {
  sqd1: {
    focusAreas: [
      "Actual turnaround time compared with the processing time stated in the Citizen's Charter",
      "Queue handling",
      "Staffing during peak hours",
      "Steps in the process that cause delays",
    ],
  },
  sqd2: {
    focusAreas: [
      "Match between posted requirements and what staff actually ask for",
      "Consistency among staff members",
      "Requirements or steps added without notice",
      "Keeping the Citizen's Charter up to date",
    ],
  },
  sqd3: {
    focusAreas: [
      "Number of steps and visits needed",
      "Payment process and payment options",
      "Back-and-forth between counters",
      "Simplifying or combining steps",
    ],
  },
  // Used only when comments on facilities exist (Phase 2).
  sqd3_physical: {
    focusAreas: [
      "Seating and waiting area",
      "Cleanliness",
      "Signage and directions",
      "Accessibility of the service area",
    ],
  },
  sqd4: {
    focusAreas: [
      "Information on the office website and social media pages",
      "Posted guides and flowcharts in the office",
      "Plain-language instructions",
      "A help desk or designated person for inquiries",
    ],
  },
  sqd5: {
    focusAreas: [
      "Match between fees charged and the posted fee schedule",
      "Telling clients the fees before the transaction",
      "Clear explanation of what each charge covers",
    ],
  },
  sqd6: {
    focusAreas: [
      "Consistent, first-come handling of clients",
      "Visibility of the complaint and feedback channel",
      "Transparency of procedures",
      "Handling of documents and personal data",
    ],
  },
  sqd7: {
    focusAreas: [
      "Front-line courtesy and client-handling training",
      "Staff knowledge of the process",
      "Response time to inquiries",
      "Staff coverage when personnel are away",
    ],
  },
  sqd8: {
    focusAreas: [
      "Completeness of service delivery",
      "Explanation given for denied or incomplete requests",
      "Follow-up on pending cases",
    ],
  },
  cc_awareness: {
    focusAreas: [
      "Staff pointing clients to the CC",
      "Orientation for first-time clients",
      "Mention of the CC on the website and social media",
    ],
  },
  cc_visibility: {
    focusAreas: [
      "Placement at the entrance and service counters",
      "Size and readability",
      "Availability of a digital copy",
    ],
  },
  cc_helpfulness: {
    focusAreas: [
      "Clarity of the CC wording",
      "Match between stated steps, fees, and times and actual practice (linked to SQD2)",
    ],
  },
};

// SQD0 has no focus areas (gap rule only). Services have none of their own
// (Part D): they reuse the office's weakest SQD areas, handled in a later step.
export function getFocusAreas(findingId: string, hasFacilitiesComments = false): string[] {
  const base = RECOMMENDATION_FRAMEWORK[findingId]?.focusAreas ?? [];
  if (findingId === "sqd3" && hasFacilitiesComments) {
    return [...base, ...RECOMMENDATION_FRAMEWORK.sqd3_physical.focusAreas];
  }
  
  return base;

  
}

export const THEME_SQD_LINK: Record<Theme, { sqd: string | null; relatedOnly?: boolean }> = {
  waiting_time:            { sqd: "sqd1" },
  requirements_mismatch:   { sqd: "sqd2" },
  complicated_process:     { sqd: "sqd3" },
  hard_to_find_info:       { sqd: "sqd4" },
  fees_costs:              { sqd: "sqd5" },
  fairness_security:       { sqd: "sqd6" },
  staff_courtesy:          { sqd: "sqd7" },
  staff_slow:              { sqd: "sqd7" },
  request_denied_or_unmet: { sqd: "sqd8" },
  physical_facilities:     { sqd: "sqd3", relatedOnly: true }, // "related to", never "explains"
  online_system:           { sqd: null },
  other:                   { sqd: null },
};