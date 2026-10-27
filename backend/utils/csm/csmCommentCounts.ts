//backend/utils/csm/csmCommentCounts.ts

import { THEME_SQD_LINK } from "@/backend/config/csm/csmRecommendations";
import { THEMES, type Theme } from "@/backend/types/csm/csmComments";


export interface ThemeCountRow {
  theme: string;
  sentiment: string;
  n: number | string; // Postgres bigint can arrive as a string
}

export interface ThemeTally { theme: Theme; positive: number; negative: number; neutral: number }

export interface CommentSignal {
  positive: number;
  negative: number;
  neutral: number;
  total: number;
  themes: ThemeTally[];     // only themes with at least one mention
  relatedOnly: boolean;     // true when every contributing theme is relatedOnly (SQD3 facilities)
}

export interface CommentCounts {
  bySqd: Record<string, CommentSignal>;  // keyed by finding id, e.g. "sqd1"
  unlinked: ThemeTally[];                // online_system, other
}

const isTheme = (t: string): t is Theme => (THEMES as readonly string[]).includes(t);

export function mergeCommentCounts(rows: ThemeCountRow[] | null | undefined): CommentCounts {
  const tallies = new Map<Theme, ThemeTally>();

  for (const r of rows ?? []) {
    if (!isTheme(r.theme)) continue;                       // ignore unknown slugs
    const n = Number(r.n);
    if (!Number.isFinite(n) || n <= 0) continue;
    if (r.sentiment !== "positive" && r.sentiment !== "negative" && r.sentiment !== "neutral") continue;

    const t = tallies.get(r.theme) ?? { theme: r.theme, positive: 0, negative: 0, neutral: 0 };
    t[r.sentiment] += n;
    tallies.set(r.theme, t);
  }

  const bySqd: Record<string, CommentSignal> = {};
  const unlinked: ThemeTally[] = [];

  for (const t of tallies.values()) {
    const link = THEME_SQD_LINK[t.theme];
    if (!link.sqd) { unlinked.push(t); continue; }

    const sig = (bySqd[link.sqd] ??= {
      positive: 0, negative: 0, neutral: 0, total: 0, themes: [], relatedOnly: true,
    });
    sig.positive += t.positive;
    sig.negative += t.negative;
    sig.neutral += t.neutral;
    sig.total += t.positive + t.negative + t.neutral;
    sig.themes.push(t);
    if (!link.relatedOnly) sig.relatedOnly = false;
  }

  // Stable order so output and tests don't depend on row order.
  for (const sig of Object.values(bySqd)) sig.themes.sort((a, b) => a.theme.localeCompare(b.theme));
  unlinked.sort((a, b) => a.theme.localeCompare(b.theme));

  return { bySqd, unlinked };
}