import type { Tier } from "@/lib/csm/csmTiers";
import type { InsightsPackage, ModelOutput } from "@/backend/types/csm/csmInsights";

export interface ValidationResult { ok: boolean; errors: string[] }

// "Very Satisfactory" must be tested before "Satisfactory"
const TIERS: Tier[] = ["Very Satisfactory", "Outstanding", "Satisfactory", "Fair", "Poor"];

// Comments about these findings may be "related to" a score, never its cause.
const CAUSAL = /\b(explain|explains|explained|because|caused?|due to|result of)\b/i;

interface Num { raw: string; value: number; decimals: number }

// Pulls numbers out of text, ignoring digits inside item labels and SQD1/CC2-style codes.
function extractNumbers(text: string, labels: string[]): Num[] {
  let t = text;
  for (const l of [...labels].sort((a, b) => b.length - a.length)) t = t.split(l).join(" ");
  t = t.replace(/\b(?:SQD|CC)\s?\d\b/gi, " ").replace(/(\d),(\d{3})/g, "$1$2");
  return [...t.matchAll(/\d+(?:\.\d+)?/g)].map((m) => ({
    raw: m[0],
    value: Number(m[0]),
    decimals: (m[0].split(".")[1] ?? "").length,
  }));
}

// "43" matches 42.86, "42.9" matches 42.86, "42.86" matches 42.86
const roundsTo = (a: number, n: Num) => Number(a.toFixed(n.decimals)) === n.value;

// Case-sensitive on purpose, so lowercase "poor" in ordinary prose is not read as a tier.
function tiersMentioned(text: string): Tier[] {
  let t = text;
  const found: Tier[] = [];
  for (const tier of TIERS) {
    const next = t.replace(new RegExp(`\\b${tier}\\b`, "g"), " ");
    if (next !== t) { found.push(tier); t = next; }
  }
  return found;
}


const BANNED_OPENER = /^\s*this report\b/i;
const BANNED_WORDS = /\b(report|findings include|multiple|various)\b/i;

function checkSummary(text: string, pkg: InsightsPackage, labels: string[]): string[] {
  const e: string[] = [];
  const sentences = text.trim().split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length > 3) e.push("summary: must be at most 3 sentences.");
  if (BANNED_OPENER.test(text) || BANNED_WORDS.test(text))
    e.push('summary: do not describe the report; avoid "report", "findings include", "multiple" and "various". State the results directly.');

  for (const f of pkg.findings)
    if (f.kind === "service" && text.includes(f.label))
      e.push(`summary: do not name services ("${f.label}").`);

  const nums = extractNumbers(text, labels);
  if (!pkg.findings.some((f) => nums.some((n) => roundsTo(f.score, n))))
    e.push("summary: must cite at least one item's score.");

  const h = pkg.highlights;
  if (h) {
    const byId = new Map(pkg.findings.map((f) => [f.id, f]));
    const lowest = h.lowest.map((id) => byId.get(id)).filter(Boolean)[0];
    if (lowest && !text.includes(lowest.label))
      e.push(`summary: must mention the lowest-scoring item "${lowest.label}" with its score and tier.`);
    const overall = h.overallId ? byId.get(h.overallId) : undefined;
    if (overall && !nums.some((n) => roundsTo(overall.score, n)))
      e.push(`summary: must state the overall satisfaction score ${overall.score}%.`);
  }
  return e;
}

export function validateOutput(raw: unknown, pkg: InsightsPackage): ValidationResult {
  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["Output must be a JSON object."] };
  }
  const o = raw as Partial<ModelOutput>;
  const errors: string[] = [];

  if (typeof o.summary !== "string" || !o.summary.trim()) errors.push("summary must be a non-empty string.");
  if (!Array.isArray(o.insights) || o.insights.length < 3 || o.insights.length > 5)
    errors.push("insights must be an array of 3 to 5 items.");
  if (!Array.isArray(o.suggestions)) errors.push("suggestions must be an array.");
  if (errors.length) return { ok: false, errors };

  const byId = new Map(pkg.findings.map((f) => [f.id, f]));
  const labels = pkg.findings.map((f) => f.label);
  const ratedSqd = pkg.findings.filter((f) => f.kind === "sqd").length;
  const allowed = [
    pkg.totalResponses,
    ratedSqd,
    ...pkg.findings.flatMap((f) => [
      f.score,
      f.nEligible,
      ...(f.rankAmongSqd !== null ? [f.rankAmongSqd] : []),
      ...(f.comments
        ? [f.comments.positive, f.comments.negative, f.comments.neutral, f.comments.total]
        : []),
    ]),
  ];

  // Every number must exist in the findings; very-small-sample services need the exact phrase;
  // comments about relatedOnly findings must not be worded as a cause.
  const checkText = (where: string, text: unknown, ids: string[]): boolean => {
    if (typeof text !== "string" || !text.trim()) {
      errors.push(`${where}: text must be a non-empty string.`);
      return false;
    }
    for (const n of extractNumbers(text, labels)) {
      if (!allowed.some((a) => roundsTo(a, n)))
        errors.push(`${where}: the number ${n.raw} does not appear in the findings.`);
    }

    // Loop 1: very-small-sample phrase (original rule)
    for (const f of pkg.findings) {
      if (!f.verySmallSample) continue;
      const mentioned = ids.includes(f.id) || text.includes(f.label);
      if (mentioned && !text.toLowerCase().includes(`based on only ${f.nEligible} answers`))
        errors.push(`${where}: "${f.label}" has only ${f.nEligible} answers, so the text must say "based on only ${f.nEligible} answers".`);
    }

    // Loop 2: relatedOnly wording (new, separate)
    for (const f of pkg.findings) {
      if (!f.comments?.relatedOnly) continue;
      const mentioned = ids.includes(f.id) || text.includes(f.label);
      if (mentioned && CAUSAL.test(text))
        errors.push(`${where}: comments about "${f.label}" are only related to the score; do not say they explain or cause it.`);
    }
    return true;
  };

  if (checkText("summary", o.summary, []))
  errors.push(...checkSummary(o.summary as string, pkg, labels));

  o.insights!.forEach((ins, i) => {
    const where = `insights[${i}]`;
    const ids = Array.isArray(ins?.findingIds) ? ins.findingIds.map(String) : [];
    if (ids.length === 0) errors.push(`${where}: findingIds must be a non-empty array.`);
    for (const id of ids) if (!byId.has(id)) errors.push(`${where}: unknown findingId "${id}".`);
    checkText(where, ins?.text, ids.filter((id) => byId.has(id)));
  });

  const covered = new Set<string>();
  o.suggestions!.forEach((s, i) => {
    const where = `suggestions[${i}]`;
    const f = byId.get(String(s?.findingId));
    if (!f) { errors.push(`${where}: unknown findingId "${s?.findingId}".`); return; }
    if (f.allowedFocusAreas.length === 0) {
      errors.push(`${where}: "${f.label}" (${f.tier}) is not eligible for a suggestion.`);
      return;
    }
    if (covered.has(f.id)) errors.push(`${where}: more than one suggestion for "${f.label}".`);
    covered.add(f.id);

    const used = Array.isArray(s.focusAreasUsed) ? s.focusAreasUsed : [];
    if (used.length === 0) errors.push(`${where}: focusAreasUsed must list at least one focus area.`);
    for (const a of used)
      if (!f.allowedFocusAreas.includes(a))
        errors.push(`${where}: focus area "${a}" is not allowed for "${f.label}".`);

    if (!checkText(where, s.text, [f.id])) return;

    // Part G rule 1: cite the item's score and tier. Rule 3: never change the tier.
    const mentioned = tiersMentioned(s.text);
    if (!mentioned.includes(f.tier)) errors.push(`${where}: must state the tier "${f.tier}" for "${f.label}".`);
    for (const t of mentioned)
      if (t !== f.tier) errors.push(`${where}: mentions the tier "${t}" but "${f.label}" is ${f.tier}.`);
    if (!extractNumbers(s.text, labels).some((n) => roundsTo(f.score, n)))
      errors.push(`${where}: must state the score ${f.score}% for "${f.label}".`);
  });

  // Every item that qualifies for a suggestion must get one
  for (const f of pkg.findings)
    if (f.allowedFocusAreas.length > 0 && !covered.has(f.id))
      errors.push(`Missing a suggestion for "${f.label}" (${f.id}).`);

  return { ok: errors.length === 0, errors };
}