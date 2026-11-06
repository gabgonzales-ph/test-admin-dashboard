import { Elysia, t } from "elysia";
import { supabase, authenticatedSupabase } from "@/backend/config/database";
import { successResponse, errorResponse } from "@/backend/utils/response";
import { buildCsmXlsx, CsmTemplateError } from "@/backend/utils/csm/csmExcel";
import { generateBlankCsmPdf, templateFileName } from "@/backend/utils/csm/csmPdfService";
import { authMiddleware } from "@/backend/middleware/auth";
import { errorHandler, AppError } from "@/backend/middleware/error";

import { resolveCsmScope, resolveOwnOffice } from "@/backend/utils/csm/csmScope";
import { redactContactDetails } from "@/lib/csm/csmRedact";
import { cleanOptional, isValidEmail, isValidContactNo } from "@/lib/csm/csmContact";
import { auditHelpers } from "@/backend/middleware/audit";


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


const SQD_T = t.Union([
  t.Literal("Strongly Disagree"), t.Literal("Disagree"), t.Literal("Neither Agree nor Disagree"),
  t.Literal("Agree"), t.Literal("Strongly Agree"), t.Literal("Not Applicable"),
]);

const todayPH = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date()); // YYYY-MM-DD

const monthRange = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return {
    from: `${y}-${mm}-01`,
    to: `${y}-${mm}-${String(last).padStart(2, "0")}`,
    yearStart: `${y}-01-01`,
    yearEnd: `${y}-12-31`,
  };
};

const MONTH_T = t.String({ pattern: "^\\d{4}-(0[1-9]|1[0-2])$" });

export const csmStatsRoute = new Elysia()
  .use(errorHandler)
  .use(authMiddleware)

  // Who am I in CSM terms? The frontend uses this to lock the UI.
  .get("/csm-response/scope", async ({ user }) => {
    const scope = await resolveCsmScope(user);
    return successResponse({
      restricted: scope.restricted,
      office_id: scope.officeId,
      office_slug: scope.officeSlug,
      office_name: scope.officeName,
    });
  })

  .get(
    "/csm-response/date-range",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const { data, error } = await authenticatedSupabase.rpc("csm_response_date_range", {
        p_office_id: scope.officeId,
      });
      if (error) {
        set.status = 500;
        return errorResponse("CSM_DATE_RANGE_FAILED", error.message);
      }
      return successResponse(data);
    },
    { query: t.Object({ office_id: t.Optional(t.String({ format: "uuid" })) }) },
  )

  .get(
    "/csm-response/stats",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const { data, error } = await authenticatedSupabase.rpc("csm_response_stats", {
        p_office_id: scope.officeId,
        p_date_from: query.date_from || null,
        p_date_to: query.date_to || null,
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
    },
  )

  .get(
    "/csm-response/logs",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const { data, error } = await authenticatedSupabase.rpc("csm_response_logs", {
        p_office_id: scope.officeId,
        p_date_from: query.date_from || null,
        p_date_to: query.date_to || null,
        p_limit: query.limit ?? 20,
        p_cursor_created_at: query.cursor_created_at || null,
        p_cursor_id: query.cursor_id || null,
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
    },
  )

  .get(
    "/csm-response/export",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const office = await resolveOfficeName(scope.officeId ?? undefined);
      if (!office.ok) {
        set.status = 404;
        return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
      }

      const year = currentYearPH();
      const effectiveDateFrom = query.date_from ?? `${year}-01-01`;
      const effectiveDateTo = query.date_to ?? `${year}-12-31`;

      const { data, error } = await authenticatedSupabase.rpc("csm_response_stats", {
        p_office_id: scope.officeId,
        p_date_from: effectiveDateFrom,
        p_date_to: effectiveDateTo,
      });
      if (error) {
        set.status = 500;
        return errorResponse("CSM_EXPORT_FAILED", error.message);
      }

      const csv = buildCsmCsv(office.name, effectiveDateFrom, effectiveDateTo, data);
      set.headers["Content-Type"] = "text/csv; charset=utf-8";
      set.headers["Content-Disposition"] =
        `attachment; filename="CSM_Tally_Sheet_${safeName(office.name)}_${effectiveDateFrom}_${effectiveDateTo}.csv"`;
      set.headers["Cache-Control"] = "no-store";
      return csv;
    },
    {
      query: t.Object({
        office_id: t.Optional(t.String({ format: "uuid" })),
        date_from: t.Optional(t.String({ format: "date" })),
        date_to: t.Optional(t.String({ format: "date" })),
      }),
    },
  )

  .get(
    "/csm-response/export/excel",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const office = await resolveOfficeName(scope.officeId ?? undefined);
      if (!office.ok) {
        set.status = 404;
        return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
      }

      const year = currentYearPH();
      const effectiveDateFrom = query.date_from ?? `${year}-01-01`;
      const effectiveDateTo = query.date_to ?? `${year}-12-31`;

      const { data, error } = await authenticatedSupabase.rpc("csm_response_stats", {
        p_office_id: scope.officeId,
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
    },
  )

  // ---------- Blank CSM form with the office name filled in ----------
  .get(
    "/csm-response/form-template",
    async ({ query, set, user }) => {
      // Restricted users are forced to their own office (any office_id they send is ignored).
      // Full-access users get the office they picked, or none for a blank line.
      const scope = await resolveCsmScope(user, query.office_id);

      let officeName: string | null = null;
      if (scope.officeId) {
        const office = await resolveOfficeName(scope.officeId);
        if (!office.ok) {
          set.status = 404;
          return errorResponse("CSM_FORM_OFFICE_NOT_FOUND", "Office not found.");
        }
        officeName = office.name;
      }

      try {
        const bytes = await generateBlankCsmPdf(query.lang, officeName);
              // Storage file name, plus the office name when one is filled in.
      const base = templateFileName(query.lang).replace(/\.pdf$/i, "");
       const filename = officeName ? `${base}_${safeName(officeName)}.pdf` : `${base}.pdf`;
        
        return new Response(new Uint8Array(bytes), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": `inline; filename="${filename}"`,
            "Cache-Control": "private, no-store",
          },
        });
      } catch (err) {
        console.error("[CSM FORM] generation failed:", err);
        set.status = 500;
        return errorResponse("CSM_FORM_TEMPLATE_UNAVAILABLE", "The form template could not be loaded.");
      }
    },
    {
      query: t.Object({
        lang: t.Union([t.Literal("tl"), t.Literal("en")]),
        office_id: t.Optional(t.String({ format: "uuid" })),
      }),
    },
  )

  // ---------- Ranking: full-access users only ----------
  .get(
    "/csm-response/ranking",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user);
      if (scope.restricted) {
        throw new AppError("Office ranking is not available for your account.", "AUTHORIZATION_ERROR", 403);
      }
      const { data, error } = await authenticatedSupabase.rpc("csm_office_ranking", {
        p_date_from: query.date_from,
        p_date_to: query.date_to,
      });
      if (error) {
        set.status = 500;
        return errorResponse("CSM_RANKING_FAILED", error.message);
      }
      return successResponse(data);
    },
    {
      query: t.Object({
        date_from: t.String({ format: "date" }),
        date_to: t.String({ format: "date" }),
      }),
    },
  )

  // ---------- Archives ----------
  .get("/csm-response/archives", async ({ set, user }) => {
    await resolveCsmScope(user);
    const { data, error } = await authenticatedSupabase.rpc("csm_archive_years");
    if (error) {
      set.status = 500;
      return errorResponse("CSM_ARCHIVE_LIST_FAILED", error.message);
    }
    return successResponse(data);
  })

  .get(
    "/csm-response/archives/:year",
    async ({ params, query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const { data, error } = await authenticatedSupabase.rpc("csm_archive_get", {
        p_year: params.year,
        p_office_id: scope.officeId,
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
    },
  )

  .get(
    "/csm-response/archives/:year/export",
    async ({ params, query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const office = await resolveOfficeName(scope.officeId ?? undefined);
      if (!office.ok) {
        set.status = 404;
        return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
      }

      const { data, error } = await authenticatedSupabase.rpc("csm_archive_get", {
        p_year: params.year,
        p_office_id: scope.officeId,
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
      const csv = buildCsmCsv(office.name, from, to, data);
      set.headers["Content-Type"] = "text/csv; charset=utf-8";
      set.headers["Content-Disposition"] =
        `attachment; filename="CSM_Tally_Sheet_${safeName(office.name)}_${from}_${to}.csv"`;
      set.headers["Cache-Control"] = "no-store";
      return csv;
    },
    {
      params: t.Object({ year: t.Numeric({ minimum: 2000, maximum: 2100 }) }),
      query: t.Object({ office_id: t.Optional(t.String({ format: "uuid" })) }),
    },
  )

  .get(
    "/csm-response/archives/:year/export/excel",
    async ({ params, query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const office = await resolveOfficeName(scope.officeId ?? undefined);
      if (!office.ok) {
        set.status = 404;
        return errorResponse("CSM_EXPORT_OFFICE_NOT_FOUND", "Office not found.");
      }

      const { data, error } = await authenticatedSupabase.rpc("csm_archive_get", {
        p_year: params.year,
        p_office_id: scope.officeId,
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
    },
  )

  // ---------- Manual Entry (written responses) ----------
  .post(
    "/csm-response/written",
    async ({ body, set, user, request }) => {
      const office = await resolveOwnOffice(user);

      if (body.transactionDate > todayPH()) {
        set.status = 422;
        return errorResponse("CSM_WRITTEN_FUTURE_DATE", "The transaction date cannot be in the future.");
      }
      if (!office.services.includes(body.service)) {
        set.status = 422;
        return errorResponse("CSM_WRITTEN_BAD_SERVICE", "That service isn't listed for your office.");
      }

      const clientName = cleanOptional(body.clientName);
      const contactNo = cleanOptional(body.contactNo);
      const email = cleanOptional(body.email);

      if (contactNo && !isValidContactNo(contactNo)) {
        set.status = 422;
        return errorResponse("CSM_WRITTEN_BAD_CONTACT", "Enter a valid contact number.");
      }
      if (email && !isValidEmail(email)) {
        set.status = 422;
        return errorResponse("CSM_WRITTEN_BAD_EMAIL", "Enter a valid email address.");
      }

      // CC1 = 4 (doesn't know the CC): CC2 and CC3 are N/A, as on the public form.
      const cc2 = body.cc1 === 4 ? 5 : body.cc2;
      const cc3 = body.cc1 === 4 ? 4 : body.cc3;

      const { data, error } = await authenticatedSupabase
        .from("csm_response")
        .insert({
          response_type: "written",
          office_id: office.id,
          office_name: office.name,
          client_type: body.clientType,
          transaction_date: body.transactionDate,
          sex: body.sex ?? null,
          age: body.age ?? null,
          region: body.region,
          service: body.service,
          cc1: body.cc1, cc2, cc3,
          sqd0: body.sqd0, sqd1: body.sqd1, sqd2: body.sqd2, sqd3: body.sqd3, sqd4: body.sqd4,
          sqd5: body.sqd5, sqd6: body.sqd6, sqd7: body.sqd7, sqd8: body.sqd8,
          comments: redactContactDetails(body.comments)?.trim().slice(0, 1000) || null,
          client_name: clientName,
          contact_no: contactNo,
          email_address: email,
        })
        .select("id, control_no, transaction_date")
        .single();

      if (error || !data) {
        console.error("[CSM WRITTEN] insert failed:", error);
        set.status = 500;
        return errorResponse("CSM_WRITTEN_FAILED", "Couldn't save the response. Please try again.");
      }

      // Audit trail for Activity Logs. Respondent name, contact, email and comments are
      // deliberately left out: the expanded log row shows this JSON on screen.
      // logUserAction catches its own errors, so a logging failure cannot fail the entry.
      await auditHelpers.logUserAction(
        user?.userId ?? null,
        "CREATE",
        "csm_response",
        data.id,
        {
          response_type: "written",
          control_no: data.control_no,
          office_id: office.id,
          office_name: office.name,
          service: body.service,
          transaction_date: data.transaction_date,
        },
        {
          ip_address: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
          user_agent: request.headers.get("user-agent") ?? undefined,
        },
      );

      return successResponse({ id: data.id, control_no: data.control_no });
    },
    {
      body: t.Object({
        clientType: t.Union([t.Literal("citizen"), t.Literal("business"), t.Literal("government")]),
        transactionDate: t.String({ format: "date" }),
        sex: t.Optional(t.Union([t.Literal("male"), t.Literal("female")])),
        age: t.Optional(t.Integer({ minimum: 1, maximum: 129 })),
        region: t.String({ minLength: 1, maxLength: 200 }),
        service: t.String({ minLength: 1, maxLength: 500 }),
        cc1: t.Integer({ minimum: 1, maximum: 4 }),
        cc2: t.Integer({ minimum: 1, maximum: 5 }),
        cc3: t.Integer({ minimum: 1, maximum: 4 }),
        sqd0: SQD_T, sqd1: SQD_T, sqd2: SQD_T, sqd3: SQD_T, sqd4: SQD_T,
        sqd5: SQD_T, sqd6: SQD_T, sqd7: SQD_T, sqd8: SQD_T,
        clientName: t.Optional(t.String({ maxLength: 200 })),
        contactNo: t.Optional(t.String({ maxLength: 50 })),
        email: t.Optional(t.String({ maxLength: 254 })),
        comments: t.Optional(t.String({ maxLength: 1000 })),
      }),
    },
  )

    .get(
    "/csm-response/written/summary",
    async ({ query, set, user }) => {
      const office = await resolveOwnOffice(user);

      const { count, error } = await authenticatedSupabase
        .from("csm_response")
        .select("id", { count: "exact", head: true })
        .eq("office_id", office.id)
        .eq("response_type", "written")
        .gte("transaction_date", query.date_from)
        .lte("transaction_date", query.date_to);

      if (error) {
        set.status = 500;
        return errorResponse("CSM_WRITTEN_SUMMARY_FAILED", "Couldn't load the count.");
      }
      return successResponse({
        office_name: office.name,
        services: office.services,
        total: count ?? 0,
      });
    },
    {
      query: t.Object({
        date_from: t.String({ format: "date" }),
        date_to: t.String({ format: "date" }),
      }),
    },
  )

  // Written responses of the user's office for one month, newest encoded first.
  .get(
    "/csm-response/written/logs",
    async ({ query, set, user }) => {
      const office = await resolveOwnOffice(user);

      const limit = query.limit ?? 20;

      let q = authenticatedSupabase
        .from("csm_response")
        .select(
          "id, control_no, created_at, transaction_date, client_type, sex, age, region, service, " +
          "client_name, contact_no, email_address, " +
          "cc1, cc2, cc3, sqd0, sqd1, sqd2, sqd3, sqd4, sqd5, sqd6, sqd7, sqd8, comments",
        )
        .eq("office_id", office.id)
        .eq("response_type", "written")
.gte("transaction_date", query.date_from)
.lte("transaction_date", query.date_to)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit + 1);

      if (query.cursor_created_at && query.cursor_id) {
        q = q.or(
          `created_at.lt.${query.cursor_created_at},` +
          `and(created_at.eq.${query.cursor_created_at},id.lt.${query.cursor_id})`,
        );
      }

      const { data, error } = await q;
      if (error) {
        set.status = 500;
        return errorResponse("CSM_WRITTEN_LOGS_FAILED", "Couldn't load the responses.");
      }

      const rows = (data ?? []) as any[];
      const hasMore = rows.length > limit;
      const page = hasMore ? rows.slice(0, limit) : rows;
      const last = page[page.length - 1];
      return successResponse({
        rows: page,
        next_cursor: hasMore && last ? { created_at: last.created_at, id: last.id } : null,
      });
    },
    {
query: t.Object({
  date_from: t.String({ format: "date" }),
  date_to: t.String({ format: "date" }),
  limit: t.Optional(t.Numeric({ minimum: 1, maximum: 50 })),
  cursor_created_at: t.Optional(t.String()),
  cursor_id: t.Optional(t.Numeric()),
}),
    },
  );

  