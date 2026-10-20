import type { InsightsPackage, ModelOutput, ModelInsight } from "@/backend/types/csm/csmInsights";

// Computed template used when Gemini fails twice. No AI narrative.
export function buildFallback(pkg: InsightsPackage): ModelOutput {
  const core = pkg.findings.filter((f) => f.kind !== "service");
  const byScore = [...core].sort((a, b) => a.score - b.score);
  const low = byScore[0];
  const high = byScore[byScore.length - 1];
  const needReview = core.filter((f) => f.priority === "High");

  const insights: ModelInsight[] = [];
  if (low)
    insights.push({
      text: `${low.label} has the lowest score at ${low.score}% (${low.tier}).`,
      findingIds: [low.id],
    });
  if (high && high !== low)
    insights.push({
      text: `${high.label} has the highest score at ${high.score}% (${high.tier}).`,
      findingIds: [high.id],
    });
  if (low)
    insights.push(
      needReview.length
        ? {
            text: `Rated Fair or Poor: ${needReview.map((f) => `${f.label} (${f.score}%)`).join(", ")}.`,
            findingIds: needReview.map((f) => f.id),
          }
        : {
            text: "No dimension or Citizen's Charter measure is rated Fair or Poor.",
            findingIds: [low.id],
          },
    );

  return {
    summary: low
      ? `Based on ${pkg.totalResponses} responses. ${low.label} has the lowest score at ${low.score}% (${low.tier}).`
      : `Based on ${pkg.totalResponses} responses.`,
    insights,
    suggestions: pkg.findings
      .filter((f) => f.allowedFocusAreas.length > 0)
      .map((f) => ({
        findingId: f.id,
        text: `${f.label} scored ${f.score}% (${f.tier}). Areas to review: ${f.allowedFocusAreas.join("; ")}.`,
        focusAreasUsed: [...f.allowedFocusAreas],
      })),
  };
}