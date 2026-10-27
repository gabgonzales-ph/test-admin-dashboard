import {
  THEMES, MAX_THEMES, MAX_SUGGESTION_CHARS,
  type ClassifiedComment,
} from "@/backend/types/csm/csmComments";

const SENTIMENTS = ["positive", "neutral", "negative", "mixed"];
const THEME_SENTIMENTS = ["positive", "neutral", "negative"];

export interface ValidationResult {
  valid: ClassifiedComment[];
  failed: { id: number; errors: string[] }[];
}

function checkItem(item: any): string[] {
  const e: string[] = [];
  if (!SENTIMENTS.includes(item?.sentiment)) e.push("sentiment not in enum");

  const themes = Array.isArray(item?.themes) ? item.themes : [];
  if (themes.length === 0) e.push("no themes (use 'other')");
  if (themes.length > MAX_THEMES) e.push(`more than ${MAX_THEMES} themes`);

  const seen = new Set<string>();
  for (const t of themes) {
    if (!(THEMES as readonly string[]).includes(t?.theme)) e.push(`unknown theme ${t?.theme}`);
    if (!THEME_SENTIMENTS.includes(t?.sentiment)) e.push(`bad theme sentiment ${t?.sentiment}`);
    if (seen.has(t?.theme)) e.push(`duplicate theme ${t?.theme}`);
    seen.add(t?.theme);
  }

  const pos = themes.some((t: any) => t?.sentiment === "positive");
  const neg = themes.some((t: any) => t?.sentiment === "negative");
  if (item?.sentiment === "mixed" && !(pos && neg)) e.push("mixed needs a positive and a negative theme");
  if (item?.sentiment === "positive" && (!pos || neg)) e.push("positive conflicts with themes");
  if (item?.sentiment === "negative" && (!neg || pos)) e.push("negative conflicts with themes");
  if (item?.sentiment === "neutral" && (pos || neg)) e.push("neutral conflicts with themes");

  if (typeof item?.has_suggestion !== "boolean") e.push("has_suggestion must be boolean");
  const text = typeof item?.suggestion_text === "string" ? item.suggestion_text.trim() : "";
  if (item?.has_suggestion === true) {
    if (!text) e.push("has_suggestion true but text empty");
    if (text.length > MAX_SUGGESTION_CHARS) e.push(`suggestion over ${MAX_SUGGESTION_CHARS} chars`);
  } else if (text) {
    e.push("suggestion_text present while has_suggestion is false");
  }
  return e;
}

export function validateClassification(inputIds: number[], output: unknown): ValidationResult {
  const rows = Array.isArray(output) ? output : [];
  const want = new Set(inputIds);
  const byId = new Map<number, any[]>();
  for (const r of rows) {
    const id = Number(r?.id);
    byId.set(id, [...(byId.get(id) ?? []), r]);
  }

  const valid: ClassifiedComment[] = [];
  const failed: ValidationResult["failed"] = [];

  for (const id of inputIds) {
    const matches = byId.get(id) ?? [];
    if (matches.length !== 1) {
      failed.push({ id, errors: [matches.length === 0 ? "id missing in output" : "id duplicated in output"] });
      continue;
    }
    const errors = checkItem(matches[0]);
    if (errors.length) failed.push({ id, errors });
    else valid.push({
      id,
      sentiment: matches[0].sentiment,
      themes: matches[0].themes,
      has_suggestion: matches[0].has_suggestion,
      suggestion_text: matches[0].has_suggestion ? matches[0].suggestion_text.trim() : null,
    });
  }
  // Extra ids the model invented are ignored, never stored.
  for (const id of byId.keys()) if (!want.has(id)) { /* dropped */ }
  return { valid, failed };
}