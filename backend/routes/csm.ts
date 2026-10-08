import { Elysia, t } from "elysia";
import { supabase, authenticatedSupabase } from "@/backend/config/database";
import { successResponse, errorResponse } from "@/backend/utils/response";
import { buildCsmXlsx, CsmTemplateError } from "@/backend/utils/csmExcel";

const ALL_OFFICES_NAME = "City Government of San Pablo";
const XLSX_CONTENT_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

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

// Current calendar year in Philippine time.
const currentYearPH = () =>
  Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date())
  );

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
  // N/A and no-answer rows are excluded from the list, the total and the
  // percentages, matching the dashboard.
  const addCC = (
    heading: string,
    allRows: any[],
    labels: Record<string, string>,
    excluded: string[],
  ) => {
    const rows = allRows.filter((row) => !excluded.includes(String(row.code)));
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
  addCC("CC1. Which of the following describes your awareness of the Citizen’s Charter (CC)?", stats?.cc1 ?? [], CSV_CC1_LABELS, ["no_answer"]);
  addCC("CC2. If aware of the CC, would you say that this office’s CC was…", stats?.cc2 ?? [], CSV_CC2_LABELS, ["5", "no_answer"]);
  addCC("CC3. If aware of the CC, how much did the CC help you in your transaction?", stats?.cc3 ?? [], CSV_CC3_LABELS, ["4", "no_answer"]);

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

  lines.push(csvRow(["Services", "Times Availed", "Overall (%)", "Overall Rating"]));
  services.forEach((row: any, i: number) => {
    lines.push(csvRow([row.service ?? "", svcCounts[i], svcPcts[i], pct2(row.overall_rating ?? 0)]));
  });
  lines.push(csvRow([
    "TOTAL",
    svcTotal,
    svcTotal === 0 ? "0.00%" : "100.00%",
    pct2(stats?.overall_satisfaction_pct ?? 0),
  ]));

  return `\uFEFF${lines.join("\r\n")}\r\n`;
};

const safeName = (name: string) =>
  name.replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "").slice(0, 80) || "Office";

// Resolves the office name for an export: the all-offices label when no office
// is selected, otherwise the office's name (or notFound for an unknown id).
const resolveOfficeName = async (
  officeId: string | undefined,
): Promise<{ ok: true; name: string } | { ok: false }> => {
  if (!officeId) return { ok: true, name: ALL_OFFICES_NAME };
  const { data: office, error } = await supabase
    .from("offices").select("name").eq("id", officeId).single();
  return error || !office ? { ok: false } : { ok: true, name: office.name };
};

// Builds the Excel tally sheet and wraps it in a download response. A missing or
// unrecognised template is reported with a clear message rather than a generic failure.
const xlsxExportResponse = async (
  set: { status?: number | string },
  args: {
    officeName: string;
    dateFrom: string;
    dateTo: string;
    year: number;
    stats: unknown;
  },
) => {
  try {
    const buffer = await buildCsmXlsx({
      officeName: args.officeName,
      dateFrom: args.dateFrom,
      dateTo: args.dateTo,
      stats: args.stats,
    });
    const filename = `CSM_Tally_Sheet_${safeName(args.officeName)}_${args.year}.xlsx`;
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": XLSX_CONTENT_TYPE,
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    set.status = 500;
    if (err instanceof CsmTemplateError) {
      return errorResponse("CSM_EXPORT_TEMPLATE_UNAVAILABLE", err.message);
    }
    return errorResponse(
      "CSM_EXPORT_FAILED",
      err instanceof Error ? err.message : "Excel export failed.",
    );
  }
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
  "/csm-response/logs",
  async ({ query, set }) => {
    const { office_id, date_from, date_to, limit, cursor_created_at, cursor_id } = query;

    const { data, error } = await authenticatedSupabase.rpc("csm_response_logs", {
      p_office_id: office_id || null,
      p_date_from: date_from || null,
      p_date_to: date_to || null,
      p_limit: limit ?? 20,
      p_cursor_created_at: cursor_created_at || null,
      p_cursor_id: cursor_id || null,
    });

    if (error) {
      set.status = 500;
      return errorResponse("CSM_LOGS_FAILED", error.message);
    }
    return successResponse(data);
  },
  {
    query: t.Object({
      office_id: t.Optional(t.String({ format: "uuid" })),
      date_from: t.Optional(t.String({ format: "date" })),
      date_to: t.Optional(t.String({ format: "date" })),
      limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
      cursor_created_at: t.Optional(t.String()),
      cursor_id: t.Optional(t.Numeric()),
    }),
  }
)
  .get(
  "/csm-response/export",
  async ({ query, set }) => {
    const { office_id, date_from, date_to } = query;

    // Default to the all-offices label; only look up a name when filtering by office.
    let officeName = ALL_OFFICES_NAME;
    if (office_id) {
      const { data: office, error: officeError } = await supabase
        .from("offices").select("name").eq("id", office_id).single();
      if (officeError || !office) {
        set.status = 404;
        return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
      }
      officeName = office.name;
    }

    // The live scope is always the current calendar year.
    const year = currentYearPH();
    const effectiveDateFrom = date_from ?? `${year}-01-01`;
    const effectiveDateTo = date_to ?? `${year}-12-31`;

    const { data, error } = await supabase.rpc("csm_response_stats", {
      p_office_id: office_id || null,
      p_date_from: effectiveDateFrom,
      p_date_to: effectiveDateTo,
    });
    if (error) {
      set.status = 500;
      return errorResponse("CSM_EXPORT_FAILED", error.message);
    }

    const csv = buildCsmCsv(officeName, effectiveDateFrom, effectiveDateTo, data);
    const period = `_${effectiveDateFrom}_${effectiveDateTo}`;
    set.headers["Content-Type"] = "text/csv; charset=utf-8";
    set.headers["Content-Disposition"] = `attachment; filename="CSM_Tally_Sheet_${safeName(officeName)}${period}.csv"`;
    set.headers["Cache-Control"] = "no-store";
    return csv;
  },
  {
    query: t.Object({
      office_id: t.Optional(t.String({ format: "uuid" })),
      date_from: t.Optional(t.String({ format: "date" })),
      date_to: t.Optional(t.String({ format: "date" })),
    }),
  }
)
  // Excel template export (same scope and statistics as the CSV export).
  .get(
  "/csm-response/export/excel",
  async ({ query, set }) => {
    const { office_id, date_from, date_to } = query;

    const office = await resolveOfficeName(office_id);
    if (!office.ok) {
      set.status = 404;
      return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
    }

    // The live scope is always the current calendar year.
    const year = currentYearPH();
    const effectiveDateFrom = date_from ?? `${year}-01-01`;
    const effectiveDateTo = date_to ?? `${year}-12-31`;

    const { data, error } = await supabase.rpc("csm_response_stats", {
      p_office_id: office_id || null,
      p_date_from: effectiveDateFrom,
      p_date_to: effectiveDateTo,
    });
    if (error) {
      set.status = 500;
      return errorResponse("CSM_EXPORT_FAILED", error.message);
    }

    return xlsxExportResponse(set, {
      officeName: office.name,
      dateFrom: effectiveDateFrom,
      dateTo: effectiveDateTo,
      year: Number(effectiveDateFrom.slice(0, 4)) || year,
      stats: data,
    });
  },
  {
    query: t.Object({
      office_id: t.Optional(t.String({ format: "uuid" })),
      date_from: t.Optional(t.String({ format: "date" })),
      date_to: t.Optional(t.String({ format: "date" })),
    }),
  }
)
  // ---------- Archives ----------
  .get(
  "/csm-response/archives",
  async ({ set }) => {
    const { data, error } = await supabase.rpc("csm_archive_years");
    if (error) {
      set.status = 500;
      return errorResponse("CSM_ARCHIVE_LIST_FAILED", error.message);
    }
    return successResponse(data);
  }
)
  .get(
  "/csm-response/archives/:year",
  async ({ params, query, set }) => {
    const { data, error } = await supabase.rpc("csm_archive_get", {
      p_year: params.year,
      p_office_id: query.office_id || null,
    });
    if (error) {
      set.status = 500;
      return errorResponse("CSM_ARCHIVE_FAILED", error.message);
    }
    if (!data) {
      set.status = 404;
      return errorResponse("CSM_ARCHIVE_NOT_FOUND", "No archive for that year and office.");
    }
    return successResponse(data);
  },
  {
    params: t.Object({ year: t.Numeric({ minimum: 2000, maximum: 2100 }) }),
    query: t.Object({ office_id: t.Optional(t.String({ format: "uuid" })) }),
  }
)
  .get(
  "/csm-response/archives/:year/export",
  async ({ params, query, set }) => {
    const { office_id } = query;

    let officeName = ALL_OFFICES_NAME;
    if (office_id) {
      const { data: office, error: officeError } = await supabase
        .from("offices").select("name").eq("id", office_id).single();
      if (officeError || !office) {
        set.status = 404;
        return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
      }
      officeName = office.name;
    }

    const { data, error } = await supabase.rpc("csm_archive_get", {
      p_year: params.year,
      p_office_id: office_id || null,
    });
    if (error) {
      set.status = 500;
      return errorResponse("CSM_EXPORT_FAILED", error.message);
    }
    if (!data) {
      set.status = 404;
      return errorResponse("CSM_ARCHIVE_NOT_FOUND", "No archive for that year and office.");
    }

    const from = `${params.year}-01-01`;
    const to = `${params.year}-12-31`;
    const csv = buildCsmCsv(officeName, from, to, data);
    set.headers["Content-Type"] = "text/csv; charset=utf-8";
    set.headers["Content-Disposition"] = `attachment; filename="CSM_Tally_Sheet_${safeName(officeName)}_${from}_${to}.csv"`;
    set.headers["Cache-Control"] = "no-store";
    return csv;
  },
  {
    params: t.Object({ year: t.Numeric({ minimum: 2000, maximum: 2100 }) }),
    query: t.Object({ office_id: t.Optional(t.String({ format: "uuid" })) }),
  }
)
  // Excel template export for an archived year (same template and builder as live).
  .get(
  "/csm-response/archives/:year/export/excel",
  async ({ params, query, set }) => {
    const { office_id } = query;

    const office = await resolveOfficeName(office_id);
    if (!office.ok) {
      set.status = 404;
      return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
    }

    const { data, error } = await supabase.rpc("csm_archive_get", {
      p_year: params.year,
      p_office_id: office_id || null,
    });
    if (error) {
      set.status = 500;
      return errorResponse("CSM_EXPORT_FAILED", error.message);
    }
    if (!data) {
      set.status = 404;
      return errorResponse("CSM_ARCHIVE_NOT_FOUND", "No archive for that year and office.");
    }

    return xlsxExportResponse(set, {
      officeName: office.name,
      dateFrom: `${params.year}-01-01`,
      dateTo: `${params.year}-12-31`,
      year: params.year,
      stats: data,
    });
  },
  {
    params: t.Object({ year: t.Numeric({ minimum: 2000, maximum: 2100 }) }),
    query: t.Object({ office_id: t.Optional(t.String({ format: "uuid" })) }),
  }
);