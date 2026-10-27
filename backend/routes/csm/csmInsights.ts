import { Elysia, t } from "elysia";
import { authenticatedSupabase } from "@/backend/config/database";
import { successResponse, errorResponse } from "@/backend/utils/response";
import { assertUser, authMiddleware } from "@/backend/middleware/auth";
import { auditHelpers } from "@/backend/middleware/audit";
import { errorHandler, AppError } from "@/backend/middleware/error";
import type { AuthUser } from "@/lib/auth";
import { resolveCsmScope } from "@/backend/utils/csm/csmScope";
import { computeFindings } from "@/backend/utils/csm/csmInsights";
import { generateInsights } from "@/backend/utils/csm/csmInsightsGenerate";
import {
  RATE_LIMIT_MS,
  resolveInsightsRange,
  retryAfterSeconds,
} from "@/backend/utils/csm/csmInsightsGuards";
import { MIN_RESPONSES, type CsmStats } from "@/backend/types/csm/csmInsights";
import {
  classifyPendingComments,
  type ClassifyResult,
} from "@/backend/utils/csm/csmCommentClassify";
import { mergeCommentCounts } from "@/backend/utils/csm/csmCommentCounts";
import { THEMES } from "@/backend/types/csm/csmComments";
import { THEME_SQD_LINK } from "@/backend/config/csm/csmRecommendations";
import { redactContactDetails } from "@/lib/csm/csmRedact";

const SQD_ORDER = ["sqd1","sqd2","sqd3","sqd4","sqd5","sqd6","sqd7","sqd8","other"];

// "other" = themes with no SQD link (online_system, other)
const themesForGroup = (group: string) =>
  THEMES.filter((th) => (group === "other" ? THEME_SQD_LINK[th].sqd === null : THEME_SQD_LINK[th].sqd === group));

const MENTIONS_PAGE = 10;

const OFFICE_T = t.Optional(t.String({ format: "uuid" }));
const DATE_T = t.Optional(t.String({ format: "date" }));

// Stable per-user key for the rate limit. AuthUser's id field name
// isn't confirmed, so take the first identifier present.
const userKey = (user: AuthUser): string => {
  const u = user as unknown as Record<string, unknown>;
  const key = u.userId ?? u.id ?? u.username;

  if (key == null) {
    throw new AppError("Could not identify the user.", "AUTHENTICATION_ERROR", 401);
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

// Classifies pending comments, then reads theme counts. Never throws: a comment
// problem must not block insights, which fall back to the existing counts.
async function analyzeComments(officeId: string | null, from: string, to: string) {
  let status: ClassifyResult = { analyzed: 0, failed: 0, pending: 0 };
  try {
    status = await classifyPendingComments({ officeId, dateFrom: from, dateTo: to });
  } catch (e) {
    status = { ...status, error: e instanceof Error ? e.message : "Comment analysis failed." };
  }

  const { data, error } = await authenticatedSupabase.rpc("csm_comment_theme_counts", {
    p_office_id: officeId,
    p_date_from: from,
    p_date_to: to,
  });
  if (error) {
    status = { ...status, error: status.error ?? error.message };
    return { status, counts: mergeCommentCounts([]) };
  }
  return { status, counts: mergeCommentCounts(data) };
}

export const csmInsightsRoute = new Elysia()
  .use(errorHandler)
  .use(authMiddleware)

  // Read the cached result only. Never calls Gemini.
  .get(
    "/csm-response/insights",
    async ({ query, set, user }) => {
      const scope = await resolveCsmScope(user, query.office_id);
      const range = resolveInsightsRange(query.date_from, query.date_to);

      if (!range.ok) {
        set.status = 422;
        return errorResponse("CSM_INSIGHTS_RANGE_INVALID", range.message);
      }

      const { data, error } = await readCache(scope.officeId ?? "all", range.from, range.to);

      if (error) {
        set.status = 500;
        return errorResponse("CSM_INSIGHTS_CACHE_FAILED", error.message);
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

  // Comment text behind one SQD's mentions. Live data, never cached.
  // Scope comes from resolveCsmScope, so a restricted user only sees their own office.
  .get(
    "/csm-response/insights/comments",
    async ({ query, set, user }) => {
      assertUser(user);
      const scope = await resolveCsmScope(user, query.office_id);
      const range = resolveInsightsRange(query.date_from, query.date_to);

      if (!range.ok) {
        set.status = 422;
        return errorResponse("CSM_INSIGHTS_RANGE_INVALID", range.message);
      }

      const themes = THEMES.filter((th) => THEME_SQD_LINK[th].sqd === query.finding_id);
      if (themes.length === 0) {
        set.status = 422;
        return errorResponse("CSM_INSIGHTS_FINDING_INVALID", "No comment themes for that item.");
      }

      const { data, error } = await authenticatedSupabase.rpc("csm_comment_mentions", {
        p_office_id: scope.officeId,
        p_date_from: range.from,
        p_date_to: range.to,
        p_themes: themes,
        p_limit: MENTIONS_PAGE,
        p_cursor_id: query.cursor_id ?? null,
      });

      if (error) {
        set.status = 500;
        return errorResponse("CSM_INSIGHTS_COMMENTS_FAILED", error.message);
      }

      const rows = (data ?? []) as {
        id: number;
        control_no: string | null; 
         service: string | null;
           office_name: string | null;
        transaction_date: string;
        comments: string | null;
        mentions: { theme: string; sentiment: string }[];
      }[];
      const page = rows.slice(0, MENTIONS_PAGE);

      return successResponse({
        items: page.map((r) => ({
          id: r.id,
          control_no: r.control_no,
            service: r.service ?? null,
             office_name: r.office_name ?? null,
          transaction_date: r.transaction_date,
          text: redactContactDetails(r.comments) ?? "",
          mentions: r.mentions,
        })),
        // The SQL returns one extra row when more exist
        next_cursor: rows.length > MENTIONS_PAGE ? page[page.length - 1].id : null,
      });
    },
    {
      query: t.Object({
        office_id: OFFICE_T,
        date_from: DATE_T,
        date_to: DATE_T,
        finding_id: t.String({ pattern: "^sqd[1-8]$" }),
        cursor_id: t.Optional(t.Numeric()),
      }),
    },
  )
  // Which SQD groups have suggestions. Light query; no comment text.
  .get(
    "/csm-response/insights/suggestions/groups",
    async ({ query, set, user }) => {
      assertUser(user);
      const scope = await resolveCsmScope(user, query.office_id);
      const range = resolveInsightsRange(query.date_from, query.date_to);
      if (!range.ok) {
        set.status = 422;
        return errorResponse("CSM_INSIGHTS_RANGE_INVALID", range.message);
      }
      const { data, error } = await authenticatedSupabase.rpc("csm_client_suggestion_themes", {
        p_office_id: scope.officeId, p_date_from: range.from, p_date_to: range.to,
      });
      if (error) {
        set.status = 500;
        return errorResponse("CSM_INSIGHTS_SUGGESTIONS_FAILED", error.message);
      }
      const present = new Set(
        ((data ?? []) as { theme: string }[]).map((r) =>
          THEME_SQD_LINK[r.theme as (typeof THEMES)[number]]?.sqd ?? "other"),
      );
      return successResponse({ groups: SQD_ORDER.filter((g) => present.has(g)) });
    },
    { query: t.Object({ office_id: OFFICE_T, date_from: DATE_T, date_to: DATE_T }) },
  )

  // One page of original comments for one group. Live, never cached, never sent to Gemini,
  // no effect on priority. A comment with themes in two SQDs appears under both.
  .get(
    "/csm-response/insights/suggestions",
    async ({ query, set, user }) => {
      assertUser(user);
      const scope = await resolveCsmScope(user, query.office_id);
      const range = resolveInsightsRange(query.date_from, query.date_to);
      if (!range.ok) {
        set.status = 422;
        return errorResponse("CSM_INSIGHTS_RANGE_INVALID", range.message);
      }
      const { data, error } = await authenticatedSupabase.rpc("csm_client_suggestion_box", {
        p_office_id: scope.officeId,
        p_date_from: range.from,
        p_date_to: range.to,
        p_themes: themesForGroup(query.group),
        p_limit: MENTIONS_PAGE,
        p_cursor_id: query.cursor_id ?? null,
      });
      if (error) {
        set.status = 500;
        return errorResponse("CSM_INSIGHTS_SUGGESTIONS_FAILED", error.message);
      }
      const rows = (data ?? []) as {
  id: number; control_no: string | null; service: string | null;
  office_name: string | null; comments: string | null;
}[];
      const page = rows.slice(0, MENTIONS_PAGE);
      return successResponse({
items: page.map((r) => ({
  id: r.id,
  control_no: r.control_no,
  service: r.service ?? null,
  office_name: r.office_name ?? null,
  text: redactContactDetails(r.comments) ?? "",
})),
        next_cursor: rows.length > MENTIONS_PAGE ? page[page.length - 1].id : null,
      });
    },
    {
      query: t.Object({
        office_id: OFFICE_T, date_from: DATE_T, date_to: DATE_T,
        group: t.String({ pattern: "^(sqd[1-8]|other)$" }),
        cursor_id: t.Optional(t.Numeric()),
      }),
    },
  )
  // Generate insights, or return the cached result unless regenerate is true.
  .post(
    "/csm-response/insights",
    async ({ body, set, user }) => {
      assertUser(user);

      const scope = await resolveCsmScope(user, body.office_id);
      const range = resolveInsightsRange(body.date_from, body.date_to);

      if (!range.ok) {
        set.status = 422;
        return errorResponse("CSM_INSIGHTS_RANGE_INVALID", range.message);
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
      const since = new Date(Date.now() - RATE_LIMIT_MS).toISOString();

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
      const { data: stats, error } = await authenticatedSupabase.rpc("csm_response_stats", {
        p_office_id: scope.officeId,
        p_date_from: from,
        p_date_to: to,
      });

      if (error) {
        set.status = 500;
        return errorResponse("CSM_INSIGHTS_STATS_FAILED", error.message);
      }

      const analysis = computeFindings(stats as CsmStats);

      if (!analysis.enoughResponses) {
        return successResponse({
          status: "not_enough",
          total_responses: analysis.totalResponses,
          minimum: MIN_RESPONSES,
        });
      }

      // 4. Reserve the rate-limit slot before the slow Gemini calls.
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

      // 4b. Classify pending comments (scope from resolveCsmScope, never the raw body)
      const comments = await analyzeComments(scope.officeId, from, to);

      const response = await generateInsights(analysis, undefined, comments.counts);
      const generatedAt = new Date().toISOString();

      const result = {
        ...response,
        analysis,
        comments: { counts: comments.counts, status: comments.status },
        generated_at: generatedAt,
      };

      if (attempt) {
        await authenticatedSupabase
          .from("csm_insights_attempts")
          .update({
            source: response.source,
            gemini_calls: response.attempts,
            error_summary: response.errors.join(" | ").slice(0, 1000) || null,
          })
          .eq("id", attempt.id);
      }

      await auditHelpers.logUserAction(
        user.userId,
        "CSM_INSIGHTS_GENERATE",
        "csm_insights",
        undefined,
        {
          scope: scopeKey,
          date_from: from,
          date_to: to,
          source: response.source,
          attempts: response.attempts,
          regenerate: !!body.regenerate,
          comments_analyzed: comments.status.analyzed,
          comments_failed: comments.status.failed,
          comments_pending: comments.status.pending,
          errors: response.errors.length
            ? response.errors.join(" | ").slice(0, 500)
            : undefined,
        },
      );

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
            { onConflict: "scope_key,date_from,date_to" },
          );

        if (cacheErr) {
          console.error("[CSM INSIGHTS] cache write failed:", cacheErr.message);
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