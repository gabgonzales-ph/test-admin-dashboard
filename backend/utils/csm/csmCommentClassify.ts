// backend/utils/csm/csmCommentClassify.ts
import { authenticatedSupabase } from "@/backend/config/database";
import { classifyComments } from "@/backend/utils/csm/csmGemini";
import { validateClassification } from "@/backend/utils/csm/csmCommentValidator";
import { MAX_BATCH, type ClassifiedComment } from "@/backend/types/csm/csmComments";

export interface ClassifyScope {
  officeId: string | null;
  dateFrom: string | null;
  dateTo: string | null;
}
export interface ClassifyResult {
  analyzed: number;
  failed: number;   // gave up this call (attempt counted)
  pending: number;  // still unanalyzed in this scope
  error?: string;   // Gemini unreachable; nothing was counted against comments
}

type Row = { id: number; comments: string };

// Unanalyzed, non-blank rows in the current filter. Blank-only comments are excluded in SQL
// so they never fill the batch or inflate "pending".
const baseQuery = (s: ClassifyScope, select: string, opts?: { count?: "exact"; head?: boolean }) => {
  let q = authenticatedSupabase
    .from("csm_response")
    .select(select, opts)
    .not("comments", "is", null)
    .filter("comments", "match", "\\S")
    .is("comment_analyzed_at", null)
    .lt("comment_analysis_attempts", 2);
  if (s.officeId) q = q.eq("office_id", s.officeId);
  if (s.dateFrom) q = q.gte("transaction_date", s.dateFrom);
  if (s.dateTo) q = q.lte("transaction_date", s.dateTo);
  return q;
};

const countPending = async (s: ClassifyScope) => {
  const { count } = await baseQuery(s, "id", { count: "exact", head: true });
  return count ?? 0;
};

const markAttempts = (ids: number[]) =>
  ids.length
    ? authenticatedSupabase.rpc("csm_mark_comment_attempt", { p_ids: ids })
    : Promise.resolve();

export async function classifyPendingComments(scope: ClassifyScope): Promise<ClassifyResult> {
  const { data, error } = await baseQuery(scope, "id, comments").order("id").limit(MAX_BATCH);
  if (error) return { analyzed: 0, failed: 0, pending: 0, error: error.message };

  const rows = (data ?? []) as unknown as Row[];
  if (rows.length === 0) return { analyzed: 0, failed: 0, pending: 0 };

  const inputs = rows.map((r) => ({ id: r.id, text: r.comments }));
  const validated: ClassifiedComment[] = [];
  let stillFailing = inputs;
  let errors: string[] = [];

  try {
    // Two rounds: first pass, then one retry of only the failed items with their errors.
    for (let round = 0; round < 2 && stillFailing.length > 0; round++) {
      const output = await classifyComments(stillFailing, round ? errors : undefined);
      const { valid, failed } = validateClassification(stillFailing.map((i) => i.id), output);
      validated.push(...valid);
      errors = failed.map((f) => `id ${f.id}: ${f.errors.join("; ")}`);
      const failedIds = new Set(failed.map((f) => f.id));
      stillFailing = stillFailing.filter((i) => failedIds.has(i.id));
    }
  } catch (e) {
    // Gemini timeout or outage: save what already validated, count nothing against comments.
    await saveValid(validated);
    return {
      analyzed: validated.length, failed: 0,
      pending: await countPending(scope),
      error: e instanceof Error ? e.message : "Classification failed.",
    };
  }

  const saved = await saveValid(validated);
  await markAttempts(stillFailing.map((i) => i.id));

  return { analyzed: saved, failed: stillFailing.length, pending: await countPending(scope) };
}

async function saveValid(items: ClassifiedComment[]): Promise<number> {
  if (items.length === 0) return 0;
  const { data, error } = await authenticatedSupabase.rpc("csm_apply_comment_analysis", { p_items: items });
  if (error) throw new Error(error.message);
  return Number(data ?? 0);
}