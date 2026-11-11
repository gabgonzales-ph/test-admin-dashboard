"use client";

import { motion } from "framer-motion";
import { Eye } from "lucide-react";
import type { CCItem, LegendTier } from "@/components/csm/shared";

/* ---------- Stat card ---------- */

const STAT_TONES: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-600",
  sky: "bg-sky-50 text-sky-600",
  amber: "bg-amber-50 text-amber-600",
  violet: "bg-violet-50 text-violet-600",
};

// Hover details for a card (for example Total Responses: online vs on-site).
export type StatBreakdown = {
  title: string;
  lines: { label: string; value: string; note?: string }[];
  sum?: { label: string; value: string };
};

export function StatCard({
  index, icon: Icon, tone, label, value, legend, interpretation, action, footer, breakdown,
}: {
  index: number;
  icon: React.ElementType;
  tone: keyof typeof STAT_TONES;
  label: string;
  value: string | null;
  legend?: LegendTier[];
  interpretation?: LegendTier | null;
  action?: React.ReactNode;
  footer?: React.ReactNode; // pinned to the bottom of the card
  // Pass undefined while loading or when the data is not available; no tooltip is shown then.
  // A card uses either `legend` or `breakdown`, not both.
  breakdown?: StatBreakdown;
}) {
  const showLegend = Boolean(legend);
  const showBreakdown = Boolean(breakdown) && !showLegend;
  const hasTooltip = showLegend || showBreakdown;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      tabIndex={hasTooltip ? 0 : undefined}
      className={`group relative flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${
        hasTooltip
          ? "cursor-help transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
          : ""
      }`}
    >
      {action && <div className="absolute right-3 top-3">{action}</div>}

      <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center self-start rounded-xl ${STAT_TONES[tone]}`}>
        <Icon className="h-4.5 w-4.5" />
      </div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      {value === null ? (
        <div className="mt-2 h-8 w-20 animate-pulse rounded-md bg-slate-100" />
      ) : (
        <p className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{value}</p>
      )}

      {/* Interpretation: segmented scale */}
      {legend && (
        <div className="mt-4">
          {value === null ? (
            <div className="h-8 w-full animate-pulse rounded bg-slate-100" />
          ) : interpretation ? (
            (() => {
              const activeIdx = legend.findIndex((l) => l.rating === interpretation.rating);
              return (
                <>
                  <div className="flex gap-1" aria-hidden="true">
                    {legend.map((l, i) => (
                      <div
                        key={l.rating}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          i <= activeIdx ? interpretation.dot : "bg-slate-100"
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-sm">
                    <span className={`font-semibold ${interpretation.text}`}>
                      {interpretation.rating}
                    </span>
                  </p>
                </>
              );
            })()
          ) : (
            <span className="text-xs text-slate-400">No rating yet</span>
          )}
        </div>
      )}

      {footer && <div className="mt-auto pt-4">{footer}</div>}

      {/* Legend tooltip */}
      {legend && (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-30 mt-2 w-80 translate-y-1 rounded-xl border border-slate-200 bg-white p-4 opacity-0 shadow-lg transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
        >
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Interpretation of Results
          </p>
          <ul className="space-y-1.5">
            {[...legend].reverse().map((l) => {
              const active = interpretation?.rating === l.rating;
              return (
                <li
                  key={l.rating}
                  className={`flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-xs ${
                    active ? "bg-slate-50 ring-1 ring-inset ring-slate-200" : ""
                  }`}
                >
                  <span className="flex items-center gap-2 font-medium text-slate-700">
                    <span className={`h-2 w-2 rounded-full ${l.dot}`} />
                    {l.rating}
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-500">{l.range}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {/* Breakdown tooltip (same look as the legend tooltip) */}
      {showBreakdown && breakdown && (
        <div
          role="tooltip"
          className="pointer-events-none absolute left-0 top-full z-30 mt-2 w-64 translate-y-1 rounded-xl border border-slate-200 bg-white p-4 opacity-0 shadow-lg transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
        >
          <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            {breakdown.title}
          </p>
          <ul className="space-y-1.5">
            {breakdown.lines.map((l) => (
              <li key={l.label} className="flex items-baseline justify-between gap-3 text-xs text-slate-600">
                <span>{l.label}</span>
                <span className="shrink-0 tabular-nums text-slate-900">
                  {l.value}
                  {l.note && <span className="ml-1.5 text-slate-400">{l.note}</span>}
                </span>
              </li>
            ))}
          </ul>
          {breakdown.sum && (
            <div className="mt-2 flex items-baseline justify-between border-t border-slate-200 pt-2 text-xs font-semibold text-slate-900">
              <span>{breakdown.sum.label}</span>
              <span className="tabular-nums">{breakdown.sum.value}</span>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}

/* ---------- CC results stat card ---------- */

// One card, three rows. Each row's tooltip is absolutely positioned, so it
// overlaps the rows below it and never changes the card's height.
export function CCStatCard({
  index, items, loading,
}: { index: number; items: CCItem[]; loading: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="relative flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <div className="mb-2 flex items-center gap-2">
        <div className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
          <Eye className="h-4 w-4" />
        </div>
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
          Citizen&apos;s Charter
        </p>
      </div>

      <div className="flex flex-1 flex-col">
        {items.map((item) => (
          <div
            key={item.label}
            tabIndex={0}
            className="group/row relative -mx-5 flex flex-1 cursor-help items-center justify-between border-t border-slate-100 px-5 py-1 transition-colors hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
          >
            <span className="text-xs text-slate-500">{item.label}</span>
            {loading ? (
              <div className="h-5 w-16 animate-pulse rounded-md bg-slate-100" />
            ) : (
              <span className="text-xl font-semibold leading-6 tabular-nums text-slate-900">
                {item.value ?? "—"}
              </span>
            )}

            <div
              role="tooltip"
              className="pointer-events-none absolute left-3 right-3 top-full z-30 mt-1 translate-y-1 rounded-xl border border-slate-200 bg-white p-3.5 opacity-0 shadow-lg transition-all duration-150 group-hover/row:translate-y-0 group-hover/row:opacity-100 group-focus-visible/row:translate-y-0 group-focus-visible/row:opacity-100"
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                {item.tooltipTitle}
              </p>
              <ul className="space-y-1">
                {item.lines.map((l) => (
                  <li key={l.label} className="flex items-baseline justify-between gap-3 text-xs text-slate-600">
                    <span>{l.label}</span>
                    <span className="shrink-0 tabular-nums text-slate-900">{l.value}</span>
                  </li>
                ))}
              </ul>
              {item.sum && (
                <div className="mt-2 flex items-baseline justify-between border-t border-slate-200 pt-2 text-xs font-semibold text-slate-900">
                  <span>{item.sum.label}</span>
                  <span className="tabular-nums">{item.sum.value}</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}