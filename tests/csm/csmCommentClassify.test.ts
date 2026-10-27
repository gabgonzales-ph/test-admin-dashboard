import { describe, it, expect, vi, beforeEach } from "vitest";

const h = vi.hoisted(() => {
  const state = {
    rows: [] as { id: number; comments: string }[],
    pendingCount: 0,
    queryError: null as { message: string } | null,
    applyError: null as { message: string } | null,
    queries: [] as any[],
    rpcCalls: [] as { fn: string; args: any }[],
  };

  function builder(select: string, opts?: { head?: boolean }) {
    const log: any = { select, opts, filters: [] as any[], order: null, limit: null };
    state.queries.push(log);
    const b: any = {};
    for (const m of ["not", "filter", "is", "lt", "eq", "gte", "lte"]) {
      b[m] = (...a: any[]) => (log.filters.push([m, ...a]), b);
    }
    b.order = (...a: any[]) => ((log.order = a), b);
    b.limit = (n: number) => ((log.limit = n), b);
    b.then = (res: any, rej: any) =>
      Promise.resolve(
        state.queryError
          ? { data: null, count: null, error: state.queryError }
          : opts?.head
            ? { count: state.pendingCount, error: null }
            : { data: state.rows.slice(0, log.limit ?? 999), error: null },
      ).then(res, rej);
    return b;
  }

  const supabase = {
    from: () => ({ select: builder }),
    rpc: (fn: string, args: any) => {
      state.rpcCalls.push({ fn, args });
      if (fn === "csm_apply_comment_analysis") {
        return Promise.resolve(
          state.applyError
            ? { data: null, error: state.applyError }
            : { data: args.p_items.length, error: null },
        );
      }
      return Promise.resolve({ data: null, error: null });
    },
  };

  return { state, supabase, classify: vi.fn() };
});

vi.mock("@/backend/config/database", () => ({ authenticatedSupabase: h.supabase }));
vi.mock("@/backend/utils/csm/csmGemini", () => ({ classifyComments: h.classify }));

import { classifyPendingComments } from "@/backend/utils/csm/csmCommentClassify";

const scope = { officeId: "office-1", dateFrom: "2026-01-01", dateTo: "2026-12-31" };
const rows = (...ids: number[]) => ids.map((id) => ({ id, comments: `comment ${id}` }));
const good = (id: number) => ({
  id, sentiment: "negative",
  themes: [{ theme: "waiting_time", sentiment: "negative" }],
  has_suggestion: false, suggestion_text: null,
});
const bad = (id: number) => ({ ...good(id), sentiment: "bogus" });

const rpc = (fn: string) => h.state.rpcCalls.filter((c) => c.fn === fn);

beforeEach(() => {
  h.state.rows = [];
  h.state.pendingCount = 0;
  h.state.queryError = null;
  h.state.applyError = null;
  h.state.queries = [];
  h.state.rpcCalls = [];
  h.classify.mockReset();
});

describe("row selection", () => {
  it("selects only unanalyzed, non-blank rows under the attempt cap, max 40", async () => {
    h.state.rows = rows(1);
    h.classify.mockResolvedValueOnce([good(1)]);
    await classifyPendingComments(scope);

    const q = h.state.queries.find((x) => !x.opts?.head);
    expect(q.limit).toBe(40);
    expect(q.filters).toContainEqual(["is", "comment_analyzed_at", null]);
    expect(q.filters).toContainEqual(["lt", "comment_analysis_attempts", 2]);
    expect(q.filters).toContainEqual(["not", "comments", "is", null]);
    expect(q.filters).toContainEqual(["filter", "comments", "match", "\\S"]);
  });

  it("applies the office and date scope", async () => {
    h.state.rows = rows(1);
    h.classify.mockResolvedValueOnce([good(1)]);
    await classifyPendingComments(scope);

    const q = h.state.queries.find((x) => !x.opts?.head);
    expect(q.filters).toContainEqual(["eq", "office_id", "office-1"]);
    expect(q.filters).toContainEqual(["gte", "transaction_date", "2026-01-01"]);
    expect(q.filters).toContainEqual(["lte", "transaction_date", "2026-12-31"]);
  });

  it("adds no office filter when the scope is all offices", async () => {
    h.state.rows = rows(1);
    h.classify.mockResolvedValueOnce([good(1)]);
    await classifyPendingComments({ ...scope, officeId: null });

    const q = h.state.queries.find((x) => !x.opts?.head);
    expect(q.filters.some((f: any[]) => f[0] === "eq")).toBe(false);
  });

  it("returns zeros and never calls Gemini when nothing is pending", async () => {
    const r = await classifyPendingComments(scope);
    expect(r).toEqual({ analyzed: 0, failed: 0, pending: 0 });
    expect(h.classify).not.toHaveBeenCalled();
  });

  it("reports a query error without calling Gemini", async () => {
    h.state.queryError = { message: "boom" };
    const r = await classifyPendingComments(scope);
    expect(r.error).toBe("boom");
    expect(h.classify).not.toHaveBeenCalled();
  });
});

describe("happy path", () => {
  it("saves one validated batch in a single RPC and marks nothing", async () => {
    h.state.rows = rows(1, 2, 3);
    h.classify.mockResolvedValueOnce([good(1), good(2), good(3)]);
    const r = await classifyPendingComments(scope);

    expect(r).toEqual({ analyzed: 3, failed: 0, pending: 0 });
    expect(rpc("csm_apply_comment_analysis")).toHaveLength(1);
    expect(rpc("csm_apply_comment_analysis")[0].args.p_items.map((i: any) => i.id)).toEqual([1, 2, 3]);
    expect(rpc("csm_mark_comment_attempt")).toHaveLength(0);
  });

  it("reports pending as the remainder after the cap", async () => {
    h.state.rows = rows(1);
    h.state.pendingCount = 7;
    h.classify.mockResolvedValueOnce([good(1)]);
    const r = await classifyPendingComments(scope);
    expect(r.pending).toBe(7);
  });
});

describe("retry", () => {
  it("retries only the failed ids and passes their errors", async () => {
    h.state.rows = rows(1, 2);
    h.classify
      .mockResolvedValueOnce([good(1), bad(2)])
      .mockResolvedValueOnce([good(2)]);
    const r = await classifyPendingComments(scope);

    expect(h.classify).toHaveBeenCalledTimes(2);
    const [retryItems, retryErrors] = h.classify.mock.calls[1];
    expect(retryItems.map((i: any) => i.id)).toEqual([2]);
    expect(retryErrors.join(" ")).toContain("id 2");

    expect(r.analyzed).toBe(2);
    expect(r.failed).toBe(0);
    expect(rpc("csm_apply_comment_analysis")[0].args.p_items.map((i: any) => i.id).sort()).toEqual([1, 2]);
    expect(rpc("csm_mark_comment_attempt")).toHaveLength(0);
  });

  it("does not send the first call any previous errors", async () => {
    h.state.rows = rows(1);
    h.classify.mockResolvedValueOnce([good(1)]);
    await classifyPendingComments(scope);
    expect(h.classify.mock.calls[0][1]).toBeUndefined();
  });

  it("marks items that fail twice and never stores them", async () => {
    h.state.rows = rows(1, 2);
    h.classify
      .mockResolvedValueOnce([good(1), bad(2)])
      .mockResolvedValueOnce([bad(2)]);
    const r = await classifyPendingComments(scope);

    expect(r.analyzed).toBe(1);
    expect(r.failed).toBe(1);
    expect(rpc("csm_mark_comment_attempt")[0].args.p_ids).toEqual([2]);
    const stored = rpc("csm_apply_comment_analysis")[0].args.p_items.map((i: any) => i.id);
    expect(stored).toEqual([1]);
  });

  it("treats null output (malformed JSON) as a failed attempt in both rounds", async () => {
    h.state.rows = rows(1, 2);
    h.classify.mockResolvedValue(null);
    const r = await classifyPendingComments(scope);

    expect(h.classify).toHaveBeenCalledTimes(2);
    expect(r.failed).toBe(2);
    expect(rpc("csm_apply_comment_analysis")).toHaveLength(0);
    expect(rpc("csm_mark_comment_attempt")[0].args.p_ids.sort()).toEqual([1, 2]);
  });
});

describe("Gemini outage", () => {
  it("returns an error, saves nothing and marks nothing when round 1 throws", async () => {
    h.state.rows = rows(1, 2);
    h.state.pendingCount = 2;
    h.classify.mockRejectedValueOnce(new Error("timeout"));
    const r = await classifyPendingComments(scope);

    expect(r.error).toBe("timeout");
    expect(r.analyzed).toBe(0);
    expect(r.failed).toBe(0);
    expect(r.pending).toBe(2);
    expect(rpc("csm_apply_comment_analysis")).toHaveLength(0);
    expect(rpc("csm_mark_comment_attempt")).toHaveLength(0);
  });

  it("keeps round-1 successes when round 2 throws, and burns no attempts", async () => {
    h.state.rows = rows(1, 2);
    h.classify
      .mockResolvedValueOnce([good(1), bad(2)])
      .mockRejectedValueOnce(new Error("503"));
    const r = await classifyPendingComments(scope);

    expect(r.error).toBe("503");
    expect(r.analyzed).toBe(1);
    expect(r.failed).toBe(0);
    expect(rpc("csm_apply_comment_analysis")[0].args.p_items.map((i: any) => i.id)).toEqual([1]);
    expect(rpc("csm_mark_comment_attempt")).toHaveLength(0);
  });
});

describe("database write failure", () => {
  it("rejects when the apply RPC fails, so the route can return a 500", async () => {
    h.state.rows = rows(1);
    h.state.applyError = { message: "constraint violated" };
    h.classify.mockResolvedValueOnce([good(1)]);
    await expect(classifyPendingComments(scope)).rejects.toThrow("constraint violated");
  });
});