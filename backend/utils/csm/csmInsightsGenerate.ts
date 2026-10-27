
import { generate } from "@/backend/utils/csm/csmGemini";
import { buildPackage } from "@/backend/utils/csm/csmInsightsPackage";
import { validateOutput } from "@/backend/utils/csm/csmInsightsValidator";
import { buildFallback } from "@/backend/utils/csm/csmInsightsFallback";
import type { CommentCounts } from "@/backend/utils/csm/csmCommentCounts";

import type {
  InsightsResult,
  InsightsPackage,
  ModelOutput,
  GapInsight,
} from "@/backend/types/csm/csmInsights";

// Part E: fixed wording, written by code, never by the model.
export const GAP_INSIGHT_TEXT = 
  "Overall satisfaction is lower than the dimension scores, which suggests factors not covered by the eight dimensions.";

export type GenerateFn = (
  pkg: InsightsPackage,
  previousErrors?: string[],
) => Promise<unknown>;

export interface InsightsResponse {
  source: "ai" | "template";
  output: ModelOutput;
  gapInsight: GapInsight | null; // The UI shows GAP_INSIGHT_TEXT when this is not null.
  attempts: number; // Gemini calls made (0 to 2).
  errors: string[]; // All attempt errors for the audit log on failure.
}

const MAX_ATTEMPTS = 2; // One try plus one retry.

// Keep only the known fields, so nothing extra from the model reaches the UI.
const clean = (o: ModelOutput): ModelOutput => ({
  summary: o.summary,
  insights: o.insights.map((i) => ({
    text: i.text,
    findingIds: i.findingIds,
  })),
  suggestions: o.suggestions.map((s) => ({
    findingId: s.findingId,
    text: s.text,
    focusAreasUsed: s.focusAreasUsed,
  })),
});

export async function generateInsights(
  result: InsightsResult,
  generateFn: GenerateFn = generate,
  counts?: CommentCounts,
): Promise<InsightsResponse> {
  const pkg = buildPackage(result, counts);

  const template = (
    attempts: number,
    errors: string[],
  ): InsightsResponse => ({
    source: "template",
    output: buildFallback(pkg),
    gapInsight: result.gapInsight,
    attempts,
    errors,
  });

  // No Gemini calls are needed when there is insufficient data
  // or no findings to analyze.
  if (!result.enoughResponses || pkg.findings.length === 0) {
    return template(0, []);
  }

  const history: string[] = [];
  let sendErrors: string[] | undefined;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const raw = await generateFn(pkg, sendErrors);
      const v = validateOutput(raw, pkg);

      if (v.ok) {
        return {
          source: "ai",
          output: clean(raw as ModelOutput),
          gapInsight: result.gapInsight,
          attempts: attempt,
          errors: [],
        };
      }

      // Preserve every validation error, including errors from the first attempt.
      history.push(
        ...v.errors.map((e) => `Attempt ${attempt}: ${e}`),
      );

      // Tell the next attempt exactly what failed validation.
      sendErrors = v.errors;
    } catch (e) {
      // Preserve transport or API errors from every failed attempt.
      history.push(
        `Attempt ${attempt}: Gemini request failed: ${
          e instanceof Error ? e.message : "unknown error"
        }`,
      );

      // Retry transport failures with the same prompt.
      sendErrors = undefined;
    }
  }

  // Return the template fallback with the complete error history.
  return template(MAX_ATTEMPTS, history);
}
