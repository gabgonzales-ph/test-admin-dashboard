import ExcelJS from "exceljs";
import { authenticatedSupabase } from "@/backend/config/database";

/* ------------------------------------------------------------------ */
/* CSM Excel template export                                           */
/*                                                                     */
/* Fills the official CSM tally-sheet template (kept in Supabase       */
/* Storage) with the numbers from csm_response_stats / csm_archive_get.*/
/* The template's own wording is never touched; only value cells are   */
/* written. Every formula in those cells is replaced by a static value */
/* so the file looks identical in Excel, Sheets, previewers and print. */
/* ------------------------------------------------------------------ */

export const CSM_TEMPLATE_BUCKET = "documents";
export const CSM_TEMPLATE_PATH = "forms/csm/csm_excel.xlsx";

const PCT_FORMAT = "0.00%";

/** Raised when the template can't be downloaded or doesn't look like the template we expect. */
export class CsmTemplateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsmTemplateError";
  }
}

/* ---------- Template layout (1-based rows) ---------- */

const AGE_FIRST_ROW = 10;
const AGE_KEYS = ["19_lower", "20_34", "35_49", "50_64", "65_higher", "unspecified"];
const SEX_FIRST_ROW = 19;
const SEX_KEYS = ["male", "female", "unspecified"];
const CUSTOMER_FIRST_ROW = 25;
const CUSTOMER_KEYS = ["citizen", "business", "government", "unspecified"];

// Template option rows, by response code. `null` is the template's "No answer"
// row: the app excludes N/A and unanswered responses from CC, so it is 0.
const CC1_FIRST_ROW = 35;
const CC1_CODES: (string | null)[] = ["1", "2", "3", "4", null];
const CC2_FIRST_ROW = 43;
const CC2_CODES: (string | null)[] = ["1", "2", "3", "4", null];
const CC3_FIRST_ROW = 51;
const CC3_CODES: (string | null)[] = ["1", "2", "3", null];

const SQD0_ROW = 62;
const SQD18_FIRST_ROW = 65; // sqd1 .. sqd8 -> rows 65..72
const SQD_OVERALL_ROW = 73;
const SQD_COUNT_COLS = ["B", "C", "D", "E", "F", "G"] as const;
const SQD_COUNT_KEYS = [
  "strongly_agree", "agree", "neutral", "disagree", "strongly_disagree", "not_applicable",
] as const;

// Services block: header row 77, fixed slots 78..91, TOTAL row 92.
const SVC_HEADER_ROW = 77;
const SVC_FIRST_ROW = 78;
const SVC_SLOT_COUNT = 14;
const SVC_TOTAL_ROW = SVC_FIRST_ROW + SVC_SLOT_COUNT; // 92
const STYLE_COLS = 10; // template uses columns A..J

/* ---------- Number helpers ---------- */

/** Percentage as a spreadsheet fraction, rounded to the 2 decimals the app displays. */
const ratingFraction = (pct: unknown): number => {
  const n = Number(pct);
  return pct == null || Number.isNaN(n) ? 0 : Math.round(n * 100) / 10000;
};

/**
 * Largest-remainder distribution in hundredths of a percent, returned as
 * fractions (0.8333 = 83.33%). Always sums to exactly 1 (or all 0 when empty),
 * matching the CSV and the dashboard.
 */
const distributeFractions = (counts: number[]): number[] => {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => 0);

  const raw = counts.map((c) => (c / total) * 10000);
  const base = raw.map(Math.floor);
  let leftover = 10000 - base.reduce((a, b) => a + b, 0);

  raw
    .map((r, i) => ({ i, frac: r - base[i] }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => { if (leftover-- > 0) base[i] += 1; });

  return base.map((bp) => bp / 10000);
};

const num = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
// "2026-10-08" -> "October 8, 2026"
const longDate = (iso: string | undefined | null) => {
  if (!iso) return null;
  const [y, m, d] = iso.split("-");
  const mi = Number(m) - 1;
  if (!y || !d || Number.isNaN(mi) || mi < 0 || mi > 11) return null;
  return `${MONTHS[mi]} ${Number(d)}, ${y}`;
};

/* ---------- Template download ---------- */

// Uses the service-role client so a private `documents` bucket still works.
// The path is a fixed constant (no user input), and the client is server-only.
export async function loadCsmTemplate(): Promise<Buffer> {
  const { data, error } = await authenticatedSupabase.storage
    .from(CSM_TEMPLATE_BUCKET)
    .download(CSM_TEMPLATE_PATH);

  if (error || !data) {
    throw new CsmTemplateError(
      "The CSM Excel template could not be loaded. Please try again or contact the administrator."
    );
  }
  return Buffer.from(await data.arrayBuffer());
}

/* ---------- Cell writers ---------- */

const setNumber = (ws: ExcelJS.Worksheet, address: string, value: number, numFmt?: string) => {
  const cell = ws.getCell(address);
  cell.value = value; // replaces any template formula with a static value
  if (numFmt) cell.numFmt = numFmt;
};

const setPercent = (ws: ExcelJS.Worksheet, address: string, fraction: number) =>
  setNumber(ws, address, fraction, PCT_FORMAT);

const cellText = (ws: ExcelJS.Worksheet, address: string) =>
  String(ws.getCell(address).text ?? "").trim().toLowerCase();

// Fail loudly (rather than writing numbers into the wrong rows) if someone
// edits the template in Storage so its layout no longer matches.
const assertTemplateLayout = (ws: ExcelJS.Worksheet) => {
  const expected: [string, string][] = [
    ["A10", "1. 19 or lower"],
    ["A19", "male"],
    ["A25", "citizen"],
    ["A35", "1. i know what"],
    ["A43", "1. easy to see"],
    ["A51", "1. helped very much"],
    ["A62", "overall satisfaction"],
    ["A65", "responsiveness"],
    ["A72", "outcome"],
    ["A73", "overall"],
    [`A${SVC_HEADER_ROW}`, "services"],
    [`A${SVC_TOTAL_ROW}`, "total"],
  ];
  const bad = expected.filter(([addr, text]) => !cellText(ws, addr).startsWith(text));
  if (bad.length > 0) {
    throw new CsmTemplateError(
      "The CSM Excel template layout was not recognised. Please contact the administrator."
    );
  }
};

/* ---------- Sections ---------- */

type DemoRow = { external?: unknown; internal?: unknown; total?: unknown };

function fillDemographics(
  ws: ExcelJS.Worksheet,
  firstRow: number,
  keys: string[],
  rows: any[],
  keyOf: (row: any) => string,
) {
  const acc = keys.map(() => ({ external: 0, internal: 0, total: 0 }));
  for (const row of rows as (DemoRow & Record<string, unknown>)[]) {
    let idx = keys.indexOf(String(keyOf(row) ?? "").toLowerCase());
    if (idx === -1) idx = keys.length - 1; // anything unrecognised -> "Did not specify"
    const external = num(row.external);
    const internal = num(row.internal);
    acc[idx].external += external;
    acc[idx].internal += internal;
    acc[idx].total += row.total != null ? num(row.total) : external + internal;
  }

  const pcts = distributeFractions(acc.map((a) => a.total));
  acc.forEach((a, i) => {
    const r = firstRow + i;
    setNumber(ws, `B${r}`, a.external);
    setNumber(ws, `C${r}`, a.internal);
    setNumber(ws, `D${r}`, a.total);
    setPercent(ws, `E${r}`, pcts[i]);
  });

  const totalRow = firstRow + keys.length;
  const external = acc.reduce((s, a) => s + a.external, 0);
  const internal = acc.reduce((s, a) => s + a.internal, 0);
  const total = acc.reduce((s, a) => s + a.total, 0);
  setNumber(ws, `B${totalRow}`, external);
  setNumber(ws, `C${totalRow}`, internal);
  setNumber(ws, `D${totalRow}`, total);
  setPercent(ws, `E${totalRow}`, total === 0 ? 0 : 1);
}

function fillCC(
  ws: ExcelJS.Worksheet,
  firstRow: number,
  codes: (string | null)[],
  rows: any[],
) {
  // Only the listed answer codes count; N/A and no-answer are excluded.
  const counts = codes.map((code) =>
    code === null
      ? 0
      : rows.filter((r) => String(r.code) === code).reduce((s, r) => s + num(r.n), 0)
  );
  const total = counts.reduce((a, b) => a + b, 0);
  const pcts = distributeFractions(counts);

  counts.forEach((c, i) => {
    setNumber(ws, `B${firstRow + i}`, c);
    setPercent(ws, `C${firstRow + i}`, pcts[i]);
  });

  const totalRow = firstRow + codes.length;
  setNumber(ws, `B${totalRow}`, total);
  setPercent(ws, `C${totalRow}`, total === 0 ? 0 : 1);
}

function fillSqdRow(ws: ExcelJS.Worksheet, rowNo: number, row: any | undefined) {
  SQD_COUNT_COLS.forEach((col, i) => setNumber(ws, `${col}${rowNo}`, num(row?.[SQD_COUNT_KEYS[i]])));
  setNumber(ws, `H${rowNo}`, num(row?.total));
  setPercent(ws, `I${rowNo}`, ratingFraction(row?.overall_rating));
}

function fillSqd(ws: ExcelJS.Worksheet, stats: any) {
  const sqd: any[] = stats?.sqd ?? [];
  fillSqdRow(ws, SQD0_ROW, sqd.find((r) => r.dim === "sqd0"));

  for (let i = 1; i <= 8; i++) {
    fillSqdRow(ws, SQD18_FIRST_ROW + i - 1, sqd.find((r) => r.dim === `sqd${i}`));
  }

  // OVERALL row: pooled totals of SQD1-8 and the pooled score.
  const sqd18 = sqd.filter((r) => /^sqd[1-8]$/.test(String(r.dim)));
  const sum = (k: string) => sqd18.reduce((s, r) => s + num(r[k]), 0);
  SQD_COUNT_COLS.forEach((col, i) => setNumber(ws, `${col}${SQD_OVERALL_ROW}`, sum(SQD_COUNT_KEYS[i])));
  setNumber(ws, `H${SQD_OVERALL_ROW}`, sum("total"));
  setPercent(ws, `I${SQD_OVERALL_ROW}`, ratingFraction(stats?.sqd1_8_overall_score));
}

/* ---------- Services (dynamic rows) ---------- */

type CellSnap = { value: ExcelJS.CellValue; style: Partial<ExcelJS.Style> };
type RowSnap = { height: number | undefined; cells: CellSnap[] };

const cloneStyle = (style: Partial<ExcelJS.Style>): Partial<ExcelJS.Style> =>
  JSON.parse(JSON.stringify(style ?? {}));

const snapshotRow = (ws: ExcelJS.Worksheet, rowNo: number): RowSnap => {
  const row = ws.getRow(rowNo);
  const cells: CellSnap[] = [];
  for (let c = 1; c <= STYLE_COLS; c++) {
    const cell = row.getCell(c);
    cells.push({ value: cell.value, style: cloneStyle(cell.style) });
  }
  return { height: row.height, cells };
};

const writeRow = (ws: ExcelJS.Worksheet, rowNo: number, snap: RowSnap, withValues: boolean) => {
  const row = ws.getRow(rowNo);
  snap.cells.forEach((s, i) => {
    const cell = row.getCell(i + 1);
    cell.value = withValues ? s.value : null;
    cell.style = cloneStyle(s.style);
  });
  row.height = snap.height as number;
};

const parseRange = (range: string) => {
  const m = /^([A-Z]+)(\d+):([A-Z]+)(\d+)$/.exec(range);
  return m ? { c1: m[1], r1: Number(m[2]), c2: m[3], r2: Number(m[4]) } : null;
};

/**
 * Makes the Services block exactly `needed` rows tall (min 1) by moving
 * everything from the TOTAL row downwards. ExcelJS does not move merged cells
 * when rows are inserted or removed, so merges at or below the first slot are
 * released and re-created at their new position.
 */
function resizeServiceRows(ws: ExcelJS.Worksheet, needed: number) {
  const shift = needed - SVC_SLOT_COUNT;
  const lastRow = Math.max(ws.rowCount, SVC_TOTAL_ROW);

  // 1. Capture everything BEFORE unmerging (unmerging resets slave-cell styles).
  const slotStyle = snapshotRow(ws, SVC_FIRST_ROW);
  const tail: RowSnap[] = [];
  for (let r = SVC_TOTAL_ROW; r <= lastRow; r++) tail.push(snapshotRow(ws, r));

  const merges = (ws.model.merges ?? [])
    .map((range: string) => ({ range, parsed: parseRange(range) }))
    .filter((m) => m.parsed && m.parsed.r1 >= SVC_FIRST_ROW)
    .map((m) => m.parsed!);

  // 2. Release merges in the Services block and below.
  for (const m of merges) ws.unMergeCells(`${m.c1}${m.r1}:${m.c2}${m.r2}`);

  // 3. Move the tail (TOTAL row, footnotes, …) to its new position.
  if (shift !== 0) {
    tail.forEach((snap, i) => writeRow(ws, SVC_TOTAL_ROW + shift + i, snap, true));

    if (shift < 0) {
      // Block shrank: blank the rows that were vacated at the bottom.
      const blank = tail[tail.length - 1];
      for (let r = lastRow + shift + 1; r <= lastRow; r++) writeRow(ws, r, blank, false);
    }
  }

  // 4. Re-create merges. Old per-slot merges (A78:C78 …) are rebuilt for the new
  //    slot count; everything else (TOTAL, footnotes) is shifted by `shift`.
  const isSlotMerge = (m: { r1: number; r2: number }) =>
    m.r1 >= SVC_FIRST_ROW && m.r2 < SVC_TOTAL_ROW && m.r1 === m.r2;

  for (const m of merges) {
    if (isSlotMerge(m)) continue;
    ws.mergeCellsWithoutStyle(`${m.c1}${m.r1 + shift}:${m.c2}${m.r2 + shift}`);
  }
  for (let r = SVC_FIRST_ROW; r < SVC_FIRST_ROW + needed; r++) {
    ws.mergeCellsWithoutStyle(`A${r}:C${r}`);
  }

  // 5. Style every slot like the template's first slot row, values cleared.
  for (let r = SVC_FIRST_ROW; r < SVC_FIRST_ROW + needed; r++) writeRow(ws, r, slotStyle, false);
}

function fillServices(ws: ExcelJS.Worksheet, stats: any) {
  // Only services with responses are listed (the app lists unavailed ones separately).
  const services: any[] = [...(stats?.services ?? [])]
    .filter((s) => s && s.service != null)
    .sort(
      (a, b) =>
        num(b.total_responses) - num(a.total_responses) ||
        String(a.service).localeCompare(String(b.service))
    );

  // Zero services still keeps one (blank) row above the TOTAL.
  const needed = Math.max(1, services.length);
  resizeServiceRows(ws, needed);

  services.forEach((s, i) => {
    const r = SVC_FIRST_ROW + i;
    ws.getCell(`A${r}`).value = String(s.service);
    setPercent(ws, `D${r}`, ratingFraction(s.overall_rating));
  });
  // Blank placeholder row (no services): keep the 0.00% format, no value.
  if (services.length === 0) ws.getCell(`D${SVC_FIRST_ROW}`).numFmt = PCT_FORMAT;

  // TOTAL = the overall SQD0 rating (not a sum of the ratings above).
  const totalRow = SVC_FIRST_ROW + needed;
  setPercent(ws, `D${totalRow}`, ratingFraction(stats?.overall_satisfaction_pct));
}

/* ---------- Public API ---------- */

export type CsmExcelInput = {
  officeName: string;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  stats: any; // csm_response_stats / csm_archive_get payload
};

/** Fills an already-downloaded template. Pure (no network), so it can be tested offline. */
export async function fillCsmTemplate(template: Buffer, input: CsmExcelInput): Promise<Buffer> {
  const { officeName, dateFrom, dateTo, stats } = input;

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(template as any);
  } catch {
    throw new CsmTemplateError(
      "The CSM Excel template is not a valid Excel file. Please contact the administrator."
    );
  }
  const ws = workbook.worksheets[0];
  if (!ws) throw new CsmTemplateError("The CSM Excel template has no worksheet.");
  assertTemplateLayout(ws);

  // Header
  ws.getCell("A3").value = officeName;
  const from = longDate(dateFrom);
  const to = longDate(dateTo);
  ws.getCell("A4").value =
    from || to ? `Period: ${from ?? "start"} – ${to ?? "end"}` : "Period: All dates";

  // Demographic profiles
  fillDemographics(ws, AGE_FIRST_ROW, AGE_KEYS, stats?.age ?? [], (r) => r.bucket);
  fillDemographics(ws, SEX_FIRST_ROW, SEX_KEYS, stats?.sex ?? [], (r) => r.sex);
  fillDemographics(ws, CUSTOMER_FIRST_ROW, CUSTOMER_KEYS, stats?.customer_type ?? [], (r) => r.client_type);

  // Citizen's Charter
  fillCC(ws, CC1_FIRST_ROW, CC1_CODES, stats?.cc1 ?? []);
  fillCC(ws, CC2_FIRST_ROW, CC2_CODES, stats?.cc2 ?? []);
  fillCC(ws, CC3_FIRST_ROW, CC3_CODES, stats?.cc3 ?? []);

  // Service quality dimensions
  fillSqd(ws, stats);

  // Services (changes row positions below it, so it goes last)
  fillServices(ws, stats);

  // Open at the top of the sheet rather than wherever the template was saved.
  ws.views = [{ ...(ws.views?.[0] ?? {}), topLeftCell: "A1", activeCell: "A1" } as any];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** Downloads the template from Supabase Storage and fills it. */
export async function buildCsmXlsx(input: CsmExcelInput): Promise<Buffer> {
  const template = await loadCsmTemplate();
  return fillCsmTemplate(template, input);
}