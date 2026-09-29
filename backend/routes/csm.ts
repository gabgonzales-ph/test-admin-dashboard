import { Elysia, t } from "elysia";
import { supabase } from "@/backend/config/database";
import { successResponse, errorResponse } from "@/backend/utils/response";

const csvEscape = (value: unknown) => {
  const text = value == null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
};

const csvRow = (values: unknown[]) => values.map(csvEscape).join(",");
const pct2 = (value: number | null | undefined) =>
  value == null || Number.isNaN(value) ? "0.00%" : `${value.toFixed(2)}%`;

// Returns 2-decimal percentages that always sum to exactly 100.00%
// (or all "0.00%" when there are no responses).
const distributePct = (counts: number[]): string[] => {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => "0.00%");

  const raw = counts.map((c) => (c / total) * 10000);
  const base = raw.map(Math.floor);
  let leftover = 10000 - base.reduce((a, b) => a + b, 0);

  raw
    .map((r, i) => ({ i, frac: r - base[i] }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => { if (leftover-- > 0) base[i] += 1; });

  return base.map((bp) => `${(bp / 100).toFixed(2)}%`);
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
// Formats a YYYY-MM-DD date string as "Month YYYY" for the CSV period line.
const monthYear = (isoDate: string | undefined) => {
  if (!isoDate) return null;
  const [year, month] = isoDate.split("-");
  const monthIndex = Number(month) - 1;
  if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return null;
  return `${MONTH_NAMES[monthIndex]} ${year}`;
};

const CSV_AGE_LABELS: Record<string, string> = {
  "19_lower": "19 or lower", "20_34": "20–34", "35_49": "35–49",
  "50_64": "50–64", "65_higher": "65 or higher", unspecified: "Did not specify",
};
const CSV_CC1_LABELS: Record<string, string> = {
  "1": "I know what a CC is and I saw this office’s CC.",
  "2": "I know what a CC is but I did not see this office’s CC.",
  "3": "I learned of the CC only when I saw this office’s CC.",
  "4": "I do not know what a CC is and I did not see this office’s CC.",
  no_answer: "No answer",
};
const CSV_CC2_LABELS: Record<string, string> = {
  "1": "Easy to see", "2": "Somewhat easy to see", "3": "Difficult to see",
  "4": "Not visible at all", "5": "No answer", no_answer: "No answer",
};
const CSV_CC3_LABELS: Record<string, string> = {
  "1": "Helped very much", "2": "Somewhat helped", "3": "Did not help",
  "4": "No answer", no_answer: "No answer",
};
const CSV_SQD_LABELS: Record<string, string> = {
  sqd0: "Overall Satisfaction", sqd1: "Responsiveness", sqd2: "Reliability",
  sqd3: "Access and Facilities", sqd4: "Communication", sqd5: "Costs",
  sqd6: "Integrity", sqd7: "Assurance", sqd8: "Outcome",
};
const csvTitleCase = (value: string) =>
  value === "unspecified" ? "Did not specify" : value.charAt(0).toUpperCase() + value.slice(1);

const SQD_HEADER = [
  "Service Quality Dimension", "Strongly Agree", "Agree", "Neither Agree nor Disagree",
  "Disagree", "Strongly Disagree", "N/A", "Total Responses", "Overall (%)",
];

const sqdRowValues = (row: any) => [
  CSV_SQD_LABELS[row.dim] ?? row.dim,
  Number(row.strongly_agree ?? 0), Number(row.agree ?? 0), Number(row.neutral ?? 0),
  Number(row.disagree ?? 0), Number(row.strongly_disagree ?? 0), Number(row.not_applicable ?? 0),
  Number(row.total ?? 0), pct2(row.overall_rating),
];

const buildCsmCsv = (
  officeName: string,
  dateFrom: string | undefined,
  dateTo: string | undefined,
  stats: any,
) => {
  const lines: string[] = [];

  lines.push(csvRow(["Name of Office", officeName]));
  const periodFrom = monthYear(dateFrom);
  const periodTo = monthYear(dateTo);
  const period = periodFrom || periodTo
    ? `${periodFrom ?? "start"} to ${periodTo ?? "end"}`
    : "All dates";
  lines.push(csvRow(["Period", period]));
  lines.push("");

  // ---------- Demographic profiles ----------
  const addDemo = (title: string, rows: any[], label: (row: any) => string) => {
    lines.push(csvRow([title, "External (No. of Responses)", "Internal (No. of Responses)", "Total", "Overall (%)"]));

    const counts = rows.map((row) => {
      const external = Number(row.external ?? 0);
      const internal = Number(row.internal ?? 0);
      return { row, external, internal, total: Number(row.total ?? external + internal) };
    });
    const pcts = distributePct(counts.map((c) => c.total));

    counts.forEach((c, i) => {
      lines.push(csvRow([label(c.row), c.external, c.internal, c.total, pcts[i]]));
    });

    const externalTotal = counts.reduce((s, c) => s + c.external, 0);
    const internalTotal = counts.reduce((s, c) => s + c.internal, 0);
    const total = counts.reduce((s, c) => s + c.total, 0);
    lines.push(csvRow(["TOTAL", externalTotal, internalTotal, total, total === 0 ? "0.00%" : "100.00%"]));
    lines.push("");
  };

  lines.push(csvRow(["Demographic Profiles"]));
  addDemo("Age", stats?.age ?? [], (row) => CSV_AGE_LABELS[row.bucket] ?? row.bucket);
  addDemo("Sex", stats?.sex ?? [], (row) => csvTitleCase(row.sex));
  addDemo("Customer Type", stats?.customer_type ?? [], (row) => csvTitleCase(row.client_type));

  // ---------- Citizen's Charter ----------
  const addCC = (heading: string, rows: any[], labels: Record<string, string>) => {
    lines.push(csvRow([heading]));
    lines.push(csvRow(["Response", "Number of Responses Received", "Percentage (Total per CC Question)"]));

    const counts = rows.map((row) => Number(row.n ?? 0));
    const total = counts.reduce((s, c) => s + c, 0);
    const pcts = distributePct(counts);

    rows.forEach((row, i) => {
      lines.push(csvRow([labels[row.code] ?? row.code, counts[i], pcts[i]]));
    });
    lines.push(csvRow(["TOTAL", total, total === 0 ? "0.00%" : "100.00%"]));
    lines.push("");
  };
  addCC("CC1. Which of the following describes your awareness of the Citizen’s Charter (CC)?", stats?.cc1 ?? [], CSV_CC1_LABELS);
  addCC("CC2. If aware of the CC, would you say that this office’s CC was…", stats?.cc2 ?? [], CSV_CC2_LABELS);
  addCC("CC3. If aware of the CC, how much did the CC help you in your transaction?", stats?.cc3 ?? [], CSV_CC3_LABELS);

  // ---------- SQD0 ----------
  lines.push(csvRow(["Overall Satisfaction"]));
  lines.push(csvRow(SQD_HEADER));
  const sqd0Row = (stats?.sqd ?? []).find((row: any) => row.dim === "sqd0");
  if (sqd0Row) lines.push(csvRow(sqdRowValues(sqd0Row)));

  lines.push("");

  // ---------- SQD1-8 ----------
  lines.push(csvRow(["Service Quality Dimensions"]));
  lines.push(csvRow(SQD_HEADER));
  const sqd18 = (stats?.sqd ?? []).filter((r: any) => r.dim !== "sqd0");
  for (const row of sqd18) lines.push(csvRow(sqdRowValues(row)));
  const sum = (k: string) => sqd18.reduce((s: number, r: any) => s + Number(r[k] ?? 0), 0);
  lines.push(csvRow([
    "Total Overall Score of SQD1-8",
    sum("strongly_agree"), sum("agree"), sum("neutral"),
    sum("disagree"), sum("strongly_disagree"), sum("not_applicable"),
    sum("total"), pct2(stats?.sqd1_8_overall_score ?? null),
  ]));
  lines.push("");

  // ---------- Services ----------
  const services = stats?.services ?? [];
  const svcCounts = services.map((row: any) => Number(row.total_responses ?? 0));
  const svcTotal = svcCounts.reduce((s: number, c: number) => s + c, 0);
  const svcPcts = distributePct(svcCounts);

  lines.push(csvRow(["Services", "Times Availed", "Overall (%)"]));
  services.forEach((row: any, i: number) => {
    lines.push(csvRow([row.service ?? "", svcCounts[i], svcPcts[i]]));
  });
  lines.push(csvRow(["TOTAL", svcTotal, svcTotal === 0 ? "0.00%" : "100.00%"]));

  return `\uFEFF${lines.join("\r\n")}\r\n`;
};

export const csmStatsRoute = new Elysia().get(
  "/csm-response/date-range",
  async ({ query, set }) => {
    const { office_id } = query;

    const { data, error } = await supabase.rpc("csm_response_date_range", {
      p_office_id: office_id || null,
    });

    if (error) {
      set.status = 500;
      return errorResponse("CSM_DATE_RANGE_FAILED", error.message);
    }

    return successResponse(data);
  },
  {
    query: t.Object({
      office_id: t.Optional(t.String({ format: "uuid" })),
    }),
  }
)
  .get(
  "/csm-response/stats",
  async ({ query, set }) => {
    const { office_id, date_from, date_to } = query;

    const { data, error } = await supabase.rpc("csm_response_stats", {
      p_office_id: office_id || null,
      p_date_from: date_from || null,
      p_date_to: date_to || null,
    });

    if (error) {
      set.status = 500;
      return errorResponse("CSM_STATS_FAILED", error.message);
    }

    return successResponse(data);
  },
  {
    query: t.Object({
      office_id: t.Optional(t.String({ format: "uuid" })),
      date_from: t.Optional(t.String({ format: "date" })),
      date_to: t.Optional(t.String({ format: "date" })),
    }),
  }
)
  .get(
  "/csm-response/export",
  async ({ query, set }) => {
    const { office_id, date_from, date_to } = query;
    if (!office_id) {
      set.status = 400;
      return errorResponse("CSM_EXPORT_OFFICE_REQUIRED", "An office must be selected before exporting CSM data.");
    }
    const { data: office, error: officeError } = await supabase.from("offices").select("name").eq("id", office_id).single();
    if (officeError || !office) {
      set.status = 404;
      return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
    }

    // When the caller doesn't supply dates (e.g. hitting this route directly
    // rather than through the dashboard), default to the office's own
    // first -> latest response range so filtering and the CSV's "Period"
    // line stay consistent with the dashboard's default behavior.
    let effectiveDateFrom = date_from;
    let effectiveDateTo = date_to;
    if (!effectiveDateFrom && !effectiveDateTo) {
      const { data: range, error: rangeError } = await supabase.rpc("csm_response_date_range", {
        p_office_id: office_id,
      });
      if (rangeError) {
        set.status = 500;
        return errorResponse("CSM_EXPORT_FAILED", rangeError.message);
      }
      effectiveDateFrom = range?.date_from ?? undefined;
      effectiveDateTo = range?.date_to ?? undefined;
    }

    const { data, error } = await supabase.rpc("csm_response_stats", {
      p_office_id: office_id, p_date_from: effectiveDateFrom || null, p_date_to: effectiveDateTo || null,
    });
    if (error) {
      set.status = 500;
      return errorResponse("CSM_EXPORT_FAILED", error.message);
    }
    const csv = buildCsmCsv(office.name, effectiveDateFrom, effectiveDateTo, data);
    const safeOfficeName = office.name.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "Office";
    const period = effectiveDateFrom || effectiveDateTo ? `_${effectiveDateFrom || "start"}_${effectiveDateTo || "end"}` : "";
    set.headers["Content-Type"] = "text/csv; charset=utf-8";
    set.headers["Content-Disposition"] = `attachment; filename="CSM_Tally_Sheet_${safeOfficeName}${period}.csv"`;
    set.headers["Cache-Control"] = "no-store";
    return csv;
  },
  { query: t.Object({ office_id: t.String({ format: "uuid" }), date_from: t.Optional(t.String({ format: "date" })), date_to: t.Optional(t.String({ format: "date" })) }) },
);