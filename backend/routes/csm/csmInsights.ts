
import { Elysia, t } from "elysia";
import { authenticatedSupabase } from "@/backend/config/database";
import { successResponse, errorResponse } from "@/backend/utils/response";
import { authMiddleware } from "@/backend/middleware/auth";
import {
  errorHandler,
  AppError,
} from "@/backend/middleware/error";
import type { AuthUser } from "@/lib/auth";
import { resolveCsmScope } from "@/backend/utils/csm/csmScope";
import { computeFindings } from "@/backend/utils/csm/csmInsights";
import { generateInsights } from "@/backend/utils/csm/csmInsightsGenerate";
import {
  RATE_LIMIT_MS,
  resolveInsightsRange,
  retryAfterSeconds,
} from "@/backend/utils/csm/csmInsightsGuards";
import {
  MIN_RESPONSES,
  type CsmStats,
} from "@/backend/types/csm/csmInsights";

const OFFICE_T = t.Optional(t.String({ format: "uuid" }));
const DATE_T = t.Optional(t.String({ format: "date" }));

// Stable per-user key for the rate limit. AuthUser's id field name
// isn't confirmed, so take the first identifier present.
const userKey = (user: AuthUser): string => {
  const u = user as unknown as Record<string, unknown>;
  const key = u.userId ?? u.id ?? u.username;

  if (key == null) {
    throw new AppError(
      "Could not identify the user.",
      "AUTHENTICATION_ERROR",
      401,
    );
  }

  return String(key);
};

const readCache = (scopeKey: string, from: string, to: string) =>
  authenticatedSupabase
    .from("csm_insights_cache")
    .select("result, generated_at")
    .eq("scope_key", scopeKey)
    .eq("date_from", from)
    .eq("date_to", to)
    .maybeSingle();

export const csmInsightsRoute = new Elysia()
  .use(errorHandler)
  .use(authMiddleware)

  // Read the cached result only. Never calls Gemini.
  .get(
    "/csm-response/insights",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const range = resolveInsightsRange(
        query.date_from,
        query.date_to,
      );

      if (!range.ok) {
        set.status = 422;
        return errorResponse(
          "CSM_INSIGHTS_RANGE_INVALID",
          range.message,
        );
      }

      const { data, error } = await readCache(
        scope.officeId ?? "all",
        range.from,
        range.to,
      );

      if (error) {
        set.status = 500;
        return errorResponse(
          "CSM_INSIGHTS_CACHE_FAILED",
          error.message,
        );
      }

      if (!data) {
        return successResponse({ status: "none" });
      }

      return successResponse({
        status: "cached",
        generated_at: data.generated_at,
        result: data.result,
      });
    },
    {
      query: t.Object({
        office_id: OFFICE_T,
        date_from: DATE_T,
        date_to: DATE_T,
      }),
    },
  )

  // Generate insights, or return the cached result unless regenerate is true.
  .post(
    "/csm-response/insights",
    async ({ body, set, user }) => {
      const scope = await resolveCsmScope(user, body.office_id);
      const range = resolveInsightsRange(
        body.date_from,
        body.date_to,
      );

      if (!range.ok) {
        set.status = 422;
        return errorResponse(
          "CSM_INSIGHTS_RANGE_INVALID",
          range.message,
        );
      }

      const { from, to } = range;
      // Restricted users always get their own office.
      const scopeKey = scope.officeId ?? "all";
      const userId = userKey(user!);

      // 1. Return cached results unless regeneration is requested.
      if (!body.regenerate) {
        const hit = await readCache(scopeKey, from, to);

        if (hit.data) {
          return successResponse({
            status: "cached",
            generated_at: hit.data.generated_at,
            result: hit.data.result,
          });
        }
      }

      // 2. Rate limit: one generation per user per 30 seconds.
      // Attempts are stored in the database.
      const since = new Date(
        Date.now() - RATE_LIMIT_MS,
      ).toISOString();

      const { data: recent } = await authenticatedSupabase
        .from("csm_insights_attempts")
        .select("created_at")
        .eq("user_id", userId)
        .gte("created_at", since)
        .order("created_at", { ascending: false })
        .limit(1);

      if (recent?.length) {
        const wait = retryAfterSeconds(recent[0].created_at);

        set.status = 429;
        set.headers["Retry-After"] = String(wait);

        return errorResponse(
          "CSM_INSIGHTS_RATE_LIMITED",
          `Please wait ${wait}s before generating again.`,
        );
      }

      // 3. Retrieve statistics using the same source and scope as the dashboard.
      const { data: stats, error } = await authenticatedSupabase.rpc(
        "csm_response_stats",
        {
          p_office_id: scope.officeId,
          p_date_from: from,
          p_date_to: to,
        },
      );

      if (error) {
        set.status = 500;
        return errorResponse(
          "CSM_INSIGHTS_STATS_FAILED",
          error.message,
        );
      }

      const analysis = computeFindings(stats as CsmStats);

      if (!analysis.enoughResponses) {
        return successResponse({
          status: "not_enough",
          total_responses: analysis.totalResponses,
          minimum: MIN_RESPONSES,
        });
      }

      // 4. Reserve the rate-limit slot before the slow Gemini call.
      const { data: attempt } = await authenticatedSupabase
        .from("csm_insights_attempts")
        .insert({
          user_id: userId,
          scope_key: scopeKey,
          date_from: from,
          date_to: to,
        })
        .select("id")
        .single();

      const response = await generateInsights(analysis);
      const generatedAt = new Date().toISOString();

      const result = {
        ...response,
        analysis,
        generated_at: generatedAt,
      };

      if (attempt) {
        await authenticatedSupabase
          .from("csm_insights_attempts")
          .update({
            source: response.source,
            gemini_calls: response.attempts,
            error_summary:
              response.errors.join(" | ").slice(0, 1000) || null,
          })
          .eq("id", attempt.id);
      }

      // TODO(audit): log through auditHelpers once its signature is known.

      // 5. Cache only validated AI output.
      // Template/fallback results are never cached.
      if (response.source === "ai") {
        const { error: cacheErr } = await authenticatedSupabase
          .from("csm_insights_cache")
          .upsert(
            {
              scope_key: scopeKey,
              date_from: from,
              date_to: to,
              result,
              total_responses: analysis.totalResponses,
              generated_by: userId,
              generated_at: generatedAt,
            },
            {
              onConflict: "scope_key,date_from,date_to",
            },
          );

        if (cacheErr) {
          console.error(
            "[CSM INSIGHTS] cache write failed:",
            cacheErr.message,
          );
        }
      }

      return successResponse({
        status: response.source === "ai" ? "generated" : "fallback",
        generated_at: generatedAt,
        result,
      });
    },
    {
      body: t.Object({
        office_id: OFFICE_T,
        date_from: DATE_T,
        date_to: DATE_T,
        regenerate: t.Optional(t.Boolean()),
      }),
    },
  );
