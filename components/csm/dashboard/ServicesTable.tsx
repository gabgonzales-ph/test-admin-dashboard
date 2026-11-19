"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { ClipboardCheck, Eye, EyeOff, Search, X } from "lucide-react";
import { Card, SkeletonRows, EmptyRow } from "../ui/tables";
import { distributePct, fmtPct, ratingTone, type CSMStats, type Office } from "../shared";
import { SERVICES_PREVIEW } from "./types";

const BTN =
  "rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30";

// Accent- and case-insensitive: "pablena" matches "Pableña". Used for search only.
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

// "Show 15 more" reveals one more page, "Show all" reveals the rest, "Show fewer" collapses back.
function ShowMoreFooter({
  text, limit, total, onLimit,
}: { text: string; limit: number; total: number; onLimit: (next: number) => void }) {
  const remaining = total - limit;
  const step = Math.min(SERVICES_PREVIEW, remaining);

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-slate-500">{text}</p>
      <div className="flex flex-wrap items-center gap-2">
        {limit > SERVICES_PREVIEW && (
          <button type="button" onClick={() => onLimit(SERVICES_PREVIEW)} className={BTN}>
            Show fewer
          </button>
        )}
        {remaining > 0 && (
          <button type="button" onClick={() => onLimit(limit + step)} className={BTN}>
            Show {step} more
          </button>
        )}
        {remaining > SERVICES_PREVIEW && (
          <button type="button" onClick={() => onLimit(total)} className={BTN}>
            Show all
          </button>
        )}
      </div>
    </div>
  );
}

export function ServicesCard({
  stats, loading, pastYear, officeId, offices,
}: {
  stats: CSMStats | null;
  loading: boolean;
  pastYear: boolean;
  officeId: string;
  offices: Office[];
}) {
  const [showUnavailed, setShowUnavailed] = useState(false);
  const [servicesLimit, setServicesLimit] = useState(SERVICES_PREVIEW);
  const [unavailedLimit, setUnavailedLimit] = useState(SERVICES_PREVIEW);
  const [query, setQuery] = useState("");
  // Phones: the one service row whose Availed / Share details are open.
  const [openRow, setOpenRow] = useState<string | null>(null);
  const deferredQuery = useDeferredValue(query);
  const q = fold(deferredQuery);
  const unavailedRef = useRef<HTMLDivElement>(null);
  // True only when the search opened the panel, so clearing the search can close it again.
  const autoOpenedRef = useRef(false);

  // Any new result set (office, dates, archive mode or year changed) collapses both lists and clears the search.
  useEffect(() => {
    setServicesLimit(SERVICES_PREVIEW);
    setUnavailedLimit(SERVICES_PREVIEW);
    setQuery("");
    setOpenRow(null);
  }, [stats]);

  // Typing also collapses both lists back to the first page.
  useEffect(() => {
    setServicesLimit(SERVICES_PREVIEW);
    setUnavailedLimit(SERVICES_PREVIEW);
    setOpenRow(null);
  }, [q]);

  // Pan to the top of the unavailed-services list when it is revealed.
  useEffect(() => {
    if (!showUnavailed || autoOpenedRef.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    unavailedRef.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [showUnavailed]);

  const services = stats?.services ?? [];
  const svcTotal = services.reduce((s, r) => s + Number(r.total_responses ?? 0), 0);
  // Percentages come from the full list, so a visible row keeps its true share even when filtered.
  const svcPcts = distributePct(services.map((r) => Number(r.total_responses ?? 0)));
  const filteredServices = services
    .map((r, i) => ({ r, pct: svcPcts[i] }))
    .filter(({ r }) => !q || fold(r.service).includes(q));
  const visibleServices = filteredServices.slice(0, servicesLimit);

  // Service text -> office name(s), for the hover tooltip on availed rows.
  const officesByService = useMemo(() => {
    const m = new Map<string, Set<string>>();
    const scope = officeId ? offices.filter((o) => o.id === officeId) : offices;
    for (const o of scope) {
      for (const s of o.services ?? []) {
        if (!s) continue;
        const k = s.trim().toLowerCase();
        let set = m.get(k);
        if (!set) {
          set = new Set();
          m.set(k, set);
        }
        set.add(o.name);
      }
    }
    return m;
  }, [offices, officeId]);

  const officeTitle = (service: string) => {
    const set = officesByService.get(service.trim().toLowerCase());
    return set ? [...set].join(" · ") : undefined;
  };

  const unavailedAll = useMemo(() => {
       if (pastYear || loading || !stats) return [];
    const norm = (s: string) => s.trim().toLowerCase();
    const availed = new Set((stats.services ?? []).map((r) => norm(r.service)));
    const scopeOffices = officeId ? offices.filter((o) => o.id === officeId) : offices;

    return scopeOffices
      .flatMap((o) =>
        (o.services ?? [])
          .filter((s) => s && !availed.has(norm(s)))
          .map((s) => ({ service: s, office: o.name })),
      )
      .sort((a, b) => a.office.localeCompare(b.office) || a.service.localeCompare(b.service));
  }, [pastYear, loading, stats, offices, officeId]);

  const unavailed = useMemo(
    () => (q ? unavailedAll.filter((u) => fold(u.service).includes(q)) : unavailedAll),
    [unavailedAll, q],
  );
  const visibleUnavailed = unavailed.slice(0, unavailedLimit);

  // Searching opens the unavailed panel when it has matches; clearing the search closes it
  // again, but only if the search was what opened it.
  useEffect(() => {
    if (pastYear || loading) return;
    if (q && unavailed.length > 0) {
      if (!showUnavailed) {
        autoOpenedRef.current = true;
        setShowUnavailed(true);
      }
    } else if (!q && autoOpenedRef.current) {
      autoOpenedRef.current = false;
      setShowUnavailed(false);
    }
    // showUnavailed is intentionally omitted: a manual close must not reopen the panel
    // until the search results change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, unavailed.length, pastYear, loading]);

  return (
    <Card
      title="Services Availed"
      icon={ClipboardCheck}
      action={
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:w-auto">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape" && query) {
                  e.stopPropagation();
                  setQuery("");
                }
              }}
              placeholder="Search by service name"
              aria-label="Search by service name"
              disabled={loading}
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:opacity-50 sm:w-86"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {!pastYear && (
            <button
              type="button"
              onClick={() => {
                autoOpenedRef.current = false;
                setShowUnavailed((v) => !v);
              }}
              disabled={loading}
              aria-expanded={showUnavailed}
              className="inline-flex w-full items-center justify-between gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 sm:w-auto sm:justify-start disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            >
              <span className="inline-flex items-center gap-1.5">
                {showUnavailed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showUnavailed ? "Hide unavailed services" : "Show unavailed services"}
              </span>
              {!loading && (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                  {unavailed.length}
                </span>
              )}
            </button>
          )}
        </div>
      }
    >
      {/* Phones: Service and Rating only. Tap a row to see Availed and Share. */}
      <div className="sm:hidden">
        <div className="flex justify-between border-b border-slate-200 pb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
          <span>Service</span>
          <span>Rating</span>
        </div>
        {loading ? (
          <div className="space-y-3 py-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-5 w-full animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : services.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">No service data yet</p>
        ) : filteredServices.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-400">
            No availed services match &ldquo;{deferredQuery.trim()}&rdquo;
          </p>
        ) : (
          visibleServices.map(({ r, pct }) => {
            const open = openRow === r.service;
            return (
              <div key={r.service} title={officeTitle(r.service)} className="border-b border-slate-100">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpenRow(open ? null : r.service)}
                  className={`-mx-2 flex w-[calc(100%+1rem)] items-start justify-between gap-3 rounded-lg px-2 py-3 text-left focus:outline-none focus-visible:bg-slate-50 ${
                    open ? "bg-slate-50" : ""
                  }`}
                >
                  <span className="min-w-0 text-sm text-slate-900">{r.service}</span>
                  <span className="shrink-0">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating ?? 0)}`}>
                      {fmtPct(r.overall_rating ?? 0)}
                    </span>
                  </span>
                </button>
                {open && (
                  <div className="mb-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
                    <span>
                      Availed <span className="ml-1 font-semibold tabular-nums text-slate-900">{r.total_responses}</span>
                    </span>
                    <span>
                      Share <span className="ml-1 font-semibold tabular-nums text-slate-900">{pct}</span>
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
        <div className="flex items-center justify-between border-t-2 border-slate-300 pt-3 text-sm font-semibold text-slate-900">
          <span>
            TOTAL
            {!loading && <span className="ml-1.5 font-semibold tabular-nums">· {svcTotal}</span>}
          </span>
          {!loading && (
            <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(stats?.overall_satisfaction_pct ?? 0)}`}>
              {fmtPct(stats?.overall_satisfaction_pct ?? 0)}
            </span>
          )}
        </div>
      </div>

      <div className="-mx-6 hidden overflow-x-auto px-6 sm:block">
        <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
          <colgroup>
            <col /><col className="w-32" /><col className="w-32" /><col className="w-32" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="border-b border-slate-200 py-2.5 pr-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Service</th>
              <th scope="col" className="border-b border-slate-200 px-2 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">No. of Times Availed</th>
              <th scope="col" className="border-b border-slate-200 px-2 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Overall (%)</th>
              <th scope="col" className="border-b border-slate-200 py-2.5 pl-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Overall Rating</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <SkeletonRows cols={4} rows={4} />
            ) : services.length === 0 ? (
              <EmptyRow cols={4} label="No service data yet" />
            ) : filteredServices.length === 0 ? (
              <EmptyRow cols={4} label={`No availed services match "${deferredQuery.trim()}"`} />
            ) : (
              visibleServices.map(({ r, pct }) => (
                <tr key={r.service} title={officeTitle(r.service)} className="hover:bg-slate-50">
                  <td className="border-b border-slate-100 py-2.5 pr-4 text-slate-900">{r.service}</td>
                  <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums text-slate-600">{r.total_responses}</td>
                  <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums text-slate-500">{pct}</td>
                  <td className="border-b border-slate-100 py-2.5 pl-2 text-right">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating ?? 0)}`}>
                      {fmtPct(r.overall_rating ?? 0)}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot>
            <tr>
              <td className="border-t-2 border-slate-300 py-2.5 pr-4 font-semibold text-slate-900">TOTAL</td>
              <td className="border-t-2 border-slate-300 px-2 py-2.5 text-right font-semibold tabular-nums text-slate-900">{loading ? null : svcTotal}</td>
              <td className="border-t-2 border-slate-300 px-2 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                {loading ? null : svcTotal === 0 ? "0.00%" : "100.00%"}
              </td>
              <td className="border-t-2 border-slate-300 py-2.5 pl-2 text-right">
                {loading ? null : (
                  <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(stats?.overall_satisfaction_pct ?? 0)}`}>
                    {fmtPct(stats?.overall_satisfaction_pct ?? 0)}
                  </span>
                )}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {!loading && filteredServices.length > SERVICES_PREVIEW && (
        <ShowMoreFooter
          text={
            q
              ? `Showing ${visibleServices.length} of ${filteredServices.length} matching services (${services.length} availed). Total covers all ${services.length}.`
              : `Showing ${visibleServices.length} of ${services.length} availed services. Total covers all ${services.length}.`
          }
          limit={servicesLimit}
          total={filteredServices.length}
          onLimit={setServicesLimit}
        />
      )}

      {showUnavailed && !pastYear && (
        <motion.div
          ref={unavailedRef}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-5 scroll-mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-3 sm:p-4"
        >
          <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Unavailed services ({unavailed.length})
          </p>
          {unavailed.length === 0 ? (
            <p className="text-sm text-slate-400">
              {q
                ? `No unavailed services match "${deferredQuery.trim()}".`
                : "Every listed service has at least one response."}
            </p>
          ) : (
            <>
              <ul className="divide-y divide-slate-200/70">
                {visibleUnavailed.map((u, i) => (
                  <li
                    key={`${u.office}-${u.service}-${i}`}
                    title={u.office}
                    className="flex flex-col gap-0.5 py-2 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <span className="text-slate-700">{u.service}</span>
                    {!officeId && <span className="shrink-0 text-xs text-slate-400">{u.office}</span>}
                  </li>
                ))}
              </ul>
              {unavailed.length > SERVICES_PREVIEW && (
                <ShowMoreFooter
                  text={`Showing ${visibleUnavailed.length} of ${unavailed.length} ${q ? "matching " : ""}unavailed services.`}
                  limit={unavailedLimit}
                  total={unavailed.length}
                  onLimit={setUnavailedLimit}
                />
              )}
            </>
          )}
        </motion.div>
      )}
    </Card>
  );
}