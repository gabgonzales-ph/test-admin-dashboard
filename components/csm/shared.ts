/* Shared types, label maps and helpers for the CSM dashboard components. */

/* ---------- Types ---------- */

export type Mode = "current" | "archive";

export interface Office {
  id: string;
  name: string;
  slug: string;
  services?: string[];
  office_no?: number | null;
}
export interface ArchiveYear {
  year: number;
  archived_at: string;
  total_responses: number;
}

export interface GroupCount {
  external: number;
  internal: number;
  total: number;
}

export interface AgeRow extends GroupCount { bucket: string }
export interface SexRow extends GroupCount { sex: string }
export interface CustomerTypeRow extends GroupCount { client_type: string }
export interface CCRow { code: string; n: number }
export interface SQDRow {
  dim: string;
  strongly_agree: number;
  agree: number;
  neutral: number;
  disagree: number;
  strongly_disagree: number;
  not_applicable: number;
  total: number;
  overall_rating: number | null;
}
export interface ServiceRow {
  service: string;
  total_responses: number;
  overall_rating: number | null;
}

export interface CSMStats {
  total_responses: number;
  online_responses?: number | null;
  written_responses?: number | null;
  offices_reporting: number;
  cc_awareness_pct: number | null;
  overall_satisfaction_pct: number | null;
  age: AgeRow[];
  sex: SexRow[];
  customer_type: CustomerTypeRow[];
  cc1: CCRow[];
  cc2: CCRow[];
  cc3: CCRow[];
  sqd: SQDRow[];
  sqd1_8_overall_score: number | null;
  services: ServiceRow[];
}

export type LegendTier = {
  min: number;
  range: string;
  rating: string;
  dot: string;
  text: string;
};

export type CCItem = {
  label: string;
  value: string | null;
  tooltipTitle: string;
  lines: { label: string; value: string }[];
  sum?: { label: string; value: string };
};

export type SqdKey =
  | "sqd0" | "sqd1" | "sqd2" | "sqd3" | "sqd4"
  | "sqd5" | "sqd6" | "sqd7" | "sqd8";

export type LogRowData = {
  id: number;
  control_no: string | null;
  office_name: string | null;
  service: string | null;
  client_type: string | null;
  client_name: string | null;
contact_no: string | null;
  sex: string | null;
  age: number | null;
  region: string | null;
  cc1: number | null;
  cc2: number | null;
  cc3: number | null;
  comments: string | null;
  email_address: string | null;
  transaction_date: string;
  created_at: string;
} & Record<SqdKey, string | null>;

export type LogCursor = { created_at: string; id: number };

/* ---------- Label maps ---------- */

export const AGE_LABELS: Record<string, string> = {
  "19_lower": "19 or lower",
  "20_34": "20–34",
  "35_49": "35–49",
  "50_64": "50–64",
  "65_higher": "65 or higher",
  unspecified: "Did not specify",
};

export const CC1_LABELS: Record<string, string> = {
  "1": "Knew about it and saw this office's CC",
  "2": "Knew about it but did not see this office's CC",
  "3": "Learned of it only upon seeing this office's CC",
  "4": "Did not know and did not see a CC",
  no_answer: "No answer",
};
export const CC2_LABELS: Record<string, string> = {
  "1": "Easy to see",
  "2": "Somewhat easy to see",
  "3": "Difficult to see",
  "4": "Not visible at all",
  "5": "N/A",
  no_answer: "No answer",
};
export const CC3_LABELS: Record<string, string> = {
  "1": "Helped very much",
  "2": "Somewhat helped",
  "3": "Did not help",
  "4": "N/A",
  no_answer: "No answer",
};

// Codes left out of the CC tables and the CC results card. CC1's code 4 is a
// real answer; CC2's N/A is 5 and CC3's N/A is 4.
export const CC_EXCLUDED: Record<"cc1" | "cc2" | "cc3", string[]> = {
  cc1: ["no_answer"],
  cc2: ["5", "no_answer"],
  cc3: ["4", "no_answer"],
};

export const SQD_LABELS: Record<string, string> = {
  sqd0: "Overall Satisfaction",
  sqd1: "Responsiveness",
  sqd2: "Reliability",
  sqd3: "Access and Facilities",
  sqd4: "Communication",
  sqd5: "Costs",
  sqd6: "Integrity",
  sqd7: "Assurance",
  sqd8: "Outcome",
};

export const SQD_COLUMNS: { key: keyof SQDRow; label: string }[] = [
  { key: "strongly_agree", label: "STRONGLY AGREE" },
  { key: "agree", label: "AGREE" },
  { key: "neutral", label: "NEUTRAL" },
  { key: "disagree", label: "DISAGREE" },
  { key: "strongly_disagree", label: "STRONGLY DISAGREE" },
  { key: "not_applicable", label: "NOT APPLICABLE" },
];

/* ---------- Formatting helpers ---------- */

export const fmtPct = (v: number | null) => (v === null ? "—" : `${v.toFixed(2)}%`);
export const fmtPct2 = fmtPct; // alias kept so existing references still compile

export const ratingTone = (v: number | null) => {
  if (v === null) return "text-slate-500 bg-slate-100 ring-slate-200";
  if (v >= 80) return "text-emerald-700 bg-emerald-50 ring-emerald-200";
  if (v >= 50) return "text-amber-700 bg-amber-50 ring-amber-200";
  return "text-red-700 bg-red-50 ring-red-200";
};

export const titleCase = (s: string) =>
  s === "unspecified" ? "Did not specify" : s.charAt(0).toUpperCase() + s.slice(1);

// Current calendar year in Philippine time.
export const getCurrentYear = () =>
  Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date())
  );

export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(iso));

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
export const timeAgo = (iso: string) => {
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  if (Math.abs(diff) > 7 * 86400) return fmtDate(iso);
  for (const [unit, secs] of [["day", 86400], ["hour", 3600], ["minute", 60]] as const) {
    if (Math.abs(diff) >= secs) return rtf.format(Math.round(diff / secs), unit);
  }
  return "just now";
};

export const sqdTone = (v: string | null) => {
  if (v === "Strongly Agree" || v === "Agree") return "text-emerald-700 bg-emerald-50 ring-emerald-200";
  if (v === "Neither Agree nor Disagree") return "text-amber-700 bg-amber-50 ring-amber-200";
  if (v === "Disagree" || v === "Strongly Disagree") return "text-red-700 bg-red-50 ring-red-200";
  return "text-slate-500 bg-slate-100 ring-slate-200";
};

/* ---------- Percentage helpers ---------- */

// Returns percentages in hundredths (4567 = 45.67%) that always sum to
// exactly 10000, or all 0 when there are no responses.
export const distributeBp = (counts: number[]): number[] => {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => 0);

  const raw = counts.map((c) => (c / total) * 10000);
  const base = raw.map(Math.floor);
  let leftover = 10000 - base.reduce((a, b) => a + b, 0);

  raw
    .map((r, i) => ({ i, frac: r - base[i] }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => {
      if (leftover-- > 0) base[i] += 1;
    });

  return base;
};

// Returns 2-decimal percentages that always sum to exactly 100.00%
// (or all "0.00%" when there are no responses).
export const distributePct = (counts: number[]): string[] => {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => "0.00%");
  return distributeBp(counts).map((bp) => `${(bp / 100).toFixed(2)}%`);
};

// Eligible CC answers only, with each choice's share in hundredths of a percent.
export const ccBreakdown = (rows: CCRow[], key: keyof typeof CC_EXCLUDED) => {
  const eligible = rows.filter((r) => !CC_EXCLUDED[key].includes(r.code));
  const total = eligible.reduce((s, r) => s + r.n, 0);
  const bps = distributeBp(eligible.map((r) => r.n));
  const bp: Record<string, number> = {};
  eligible.forEach((r, i) => {
    bp[r.code] = bps[i];
  });
  return { total, bp };
};

/* ---------- Interpretation legend ---------- */

// Listed lowest -> highest so the segmented bar fills left to right.
export const SQD0_LEGEND: LegendTier[] = [
  { min: 0,  range: "Below 60.0%",  rating: "Poor",              dot: "bg-red-500",     text: "text-red-600" },
  { min: 60, range: "60.0% – 79.9%", rating: "Fair",              dot: "bg-amber-500",   text: "text-amber-600" },
  { min: 80, range: "80.0% – 89.9%", rating: "Satisfactory",      dot: "bg-sky-500",     text: "text-sky-600" },
  { min: 90, range: "90.0% – 94.9%", rating: "Very Satisfactory", dot: "bg-emerald-500", text: "text-emerald-600" },
  { min: 95, range: "95.0% – 100%",  rating: "Outstanding",       dot: "bg-violet-500",  text: "text-violet-600" },
];

// Uses thresholds rather than the printed ranges, so a 2-decimal value like
// 79.95 lands in the lower tier instead of falling between 79.9 and 80.0.
export const interpret = (v: number | null, legend: LegendTier[]): LegendTier | null => {
  if (v === null) return null;
  for (let i = legend.length - 1; i >= 0; i--) {
    if (v >= legend[i].min) return legend[i];
  }
  return legend[0];
};


export interface RankingRow {
  office_id: string;
  office_name: string;
  office_no: number | null;
  total_responses: number;
  awareness: number | null;
  visibility: number | null;
  helpfulness: number | null;
  sqd0: number | null;
}

// Offices below this many responses are listed but not ranked.
export const RANKING_MIN_RESPONSES = 10;