export const RATE_LIMIT_MS = 30_000;

export const currentYearPH = (now = new Date()) =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric" }).format(now));

export type RangeResult =
  | { ok: true; from: string; to: string }
  | { ok: false; message: string };

// Insights cover the current calendar year only (archive years are disabled server-side).
export function resolveInsightsRange(
  dateFrom?: string,
  dateTo?: string,
  year = currentYearPH(),
): RangeResult {
  const from = dateFrom ?? `${year}-01-01`;
  const to = dateTo ?? `${year}-12-31`;
  if (from.slice(0, 4) !== String(year) || to.slice(0, 4) !== String(year))
    return { ok: false, message: "Insights are available for the current year only." };
  if (from > to)
    return { ok: false, message: "The start date must not be after the end date." };
  return { ok: true, from, to };
}

export function retryAfterSeconds(
  lastAttemptIso: string,
  now = Date.now(),
  windowMs = RATE_LIMIT_MS,
): number {
  const elapsed = now - new Date(lastAttemptIso).getTime();
  return Math.max(0, Math.ceil((windowMs - elapsed) / 1000));
}