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
  index, icon: Icon, tone, label, shortLabel, caption, value, legend, interpretation, action, footer, breakdown,
  className = "", compactRow = false, tooltipAlign = "start",
  tipOpen, onTipOpen, onTipClose, sharedLegend,
}: {
  // Below sm, the card's own legend tooltip is hidden and tapping the card toggles one legend panel
  // shared with its sibling cards (see LegendPanel). From sm up the hover tooltip works as before.
  sharedLegend?: { open: boolean; onToggle: () => void; panelId: string };
  // Controlled tooltip (so the parent can keep only one open at a time). While `tipOpen` is
  // defined the tooltip follows it on tap below sm; from sm up it opens on hover (or keyboard focus only),
  // so clicking a card with a mouse doesn't pin it open.
  // Leave all three undefined to keep the old behavior (hover or focus on the card).
  tipOpen?: boolean;
  onTipOpen?: () => void;
  onTipClose?: () => void;
  // Extra classes for the card root, e.g. grid column spans.
  className?: string;
  // Mobile only: lay the card out as one row (icon, label, value) instead of a stack.
  compactRow?: boolean;
  // Mobile only: "end" anchors the tooltip to the card's right edge so it can't run off-screen
  // when the card sits in the right-hand column. From sm up the tooltip is always left-anchored.
  tooltipAlign?: "start" | "end";
  index: number;
  icon: React.ElementType;
  tone: keyof typeof STAT_TONES;
  label: string;
  // Mobile only: show `shortLabel` (with an optional `caption`) beside the icon instead of the long
  // label, so narrow two-column cards don't wrap into three cramped lines. The full `label` stays
  // available to screen readers and is shown from sm up.
  shortLabel?: string;
  caption?: string;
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
  const tipSide = tooltipAlign === "end" ? "right-0 sm:left-0 sm:right-auto" : "left-0";
  const row = compactRow;
  const controlled = tipOpen !== undefined;
  const tipShow = controlled
    ? `${tipOpen ? "max-sm:translate-y-0 max-sm:opacity-100" : ""} [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 sm:group-focus-visible:translate-y-0 sm:group-focus-visible:opacity-100`
    : "group-hover:translate-y-0 group-hover:opacity-100 max-sm:group-focus:translate-y-0 max-sm:group-focus:opacity-100 sm:group-focus-visible:translate-y-0 sm:group-focus-visible:opacity-100";

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      tabIndex={hasTooltip ? 0 : undefined}
      data-stat-tip={hasTooltip && !sharedLegend ? "" : undefined}
      onFocus={hasTooltip ? onTipOpen : undefined}
      onBlur={hasTooltip ? onTipClose : undefined}
      {...(sharedLegend
        ? {
            "data-legend-trigger": "",
            "aria-expanded": sharedLegend.open,
            "aria-controls": sharedLegend.panelId,
            onClick: sharedLegend.onToggle,
            onKeyDown: (e: React.KeyboardEvent) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                sharedLegend.onToggle();
              }
            },
          }
        : {})}
      className={`group relative flex flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5 ${
        row ? "max-sm:flex-row max-sm:items-center max-sm:gap-3" : ""
      } ${
        hasTooltip
          ? "cursor-help transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
          : ""
      } ${className}`}
    >
      {action && <div className="absolute right-3 top-3">{action}</div>}

      {/* Icon + label. Below sm a card with a shortLabel shows them as one compact header row;
          otherwise (and from sm up) the wrapper vanishes and icon and label stack as before. */}
      <div className={shortLabel ? "mb-2.5 flex items-center gap-2 sm:contents" : "contents"}>
        <div
          className={`mb-2 inline-flex h-8 w-8 shrink-0 items-center justify-center self-start rounded-xl sm:mb-3 sm:h-9 sm:w-9 ${
            row ? "max-sm:mb-0 max-sm:self-center" : ""
          } ${shortLabel ? "max-sm:mb-0 max-sm:self-center" : ""} ${STAT_TONES[tone]}`}
        >
          <Icon className="h-4.5 w-4.5" />
        </div>
        <p className={`text-[11px] font-medium uppercase leading-snug tracking-wide text-slate-500 sm:text-xs ${row ? "max-sm:flex-1" : ""} ${shortLabel ? "min-w-0" : ""}`}>
          {shortLabel ? (
            <>
              <span aria-hidden="true" className="block text-xs font-semibold text-slate-700 sm:hidden">
                {shortLabel}
              </span>
              {caption && (
                <span aria-hidden="true" className="block text-[11px] font-normal normal-case leading-tight tracking-normal text-slate-400 sm:hidden">
                  {caption}
                </span>
              )}
              <span className="max-sm:sr-only">{label}</span>
            </>
          ) : (
            label
          )}
        </p>
      </div>
      {value === null ? (
        <div className={`mt-2 h-8 w-20 animate-pulse rounded-md bg-slate-100 ${row ? "max-sm:mt-0" : ""}`} />
      ) : (
        <p className={`mt-1 text-2xl font-semibold tabular-nums text-slate-900 sm:text-3xl ${row ? "max-sm:mt-0" : ""}`}>
          {value}
        </p>
      )}

      {/* Interpretation: segmented scale */}
      {legend && (
        <div className="mt-2.5 sm:mt-4">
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
                  <p className="mt-1.5 text-xs sm:mt-2 sm:text-sm">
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
          className={`pointer-events-none absolute ${tipSide} top-full z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] ${
            sharedLegend ? "max-sm:hidden" : ""
          } translate-y-1 rounded-xl border border-slate-200 bg-white p-4 opacity-0 shadow-lg transition-all duration-150 ${tipShow}`}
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
          className={`pointer-events-none absolute ${tipSide} top-full z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] translate-y-1 rounded-xl border border-slate-200 bg-white p-4 opacity-0 shadow-lg transition-all duration-150 ${tipShow}`}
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

/* ---------- Shared legend panel (mobile) ---------- */

// One legend for several cards. It is absolutely positioned against the nearest `relative`
// ancestor (the stat grid) and spans its full width just below it, so its position never
// depends on which card was tapped. `marks` flags the tier each card currently falls in.
export function LegendPanel({
  id, open, legend, marks, className = "",
}: {
  id: string;
  open: boolean;
  legend: LegendTier[];
  marks: { label: string; rating: string | null | undefined }[];
  className?: string;
}) {
  return (
    <div
      id={id}
      role="region"
      aria-label="Interpretation of Results"
      aria-hidden={!open}
      className={`absolute inset-x-0 top-full z-30 mt-2 rounded-xl border border-slate-200 bg-white p-4 shadow-lg transition-all duration-150 ${
        open ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-1 opacity-0"
      } ${className}`}
    >
      <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
        Interpretation of Results
      </p>
      <ul className="space-y-1.5">
        {[...legend].reverse().map((l) => {
          const here = marks.filter((m) => m.rating === l.rating);
          return (
            <li
              key={l.rating}
              className={`flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-xs ${
                here.length ? "bg-slate-50 ring-1 ring-inset ring-slate-200" : ""
              }`}
            >
              <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
                <span className={`h-2 w-2 shrink-0 rounded-full ${l.dot}`} />
                {l.rating}
                {here.map((m) => (
                  <span key={m.label} className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                    {m.label}
                  </span>
                ))}
              </span>
              <span className="shrink-0 tabular-nums text-slate-500">{l.range}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- CC results stat card ---------- */

// One card, three rows. Each row's tooltip is absolutely positioned, so it
// overlaps the rows below it and never changes the card's height.
export function CCStatCard({
  index, items, loading, className = "",
}: { index: number; items: CCItem[]; loading: boolean; className?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className={`relative flex flex-col rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-5 ${className}`}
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
            className="group/row relative -mx-3 flex flex-1 cursor-help items-center justify-between border-t border-slate-100 px-3 py-1.5 transition-colors hover:bg-slate-50 focus:bg-slate-50 focus:outline-none sm:-mx-5 sm:px-5 sm:py-1"
          >
            <span className="text-xs text-slate-500">{item.label}</span>
            {loading ? (
              <div className="h-5 w-16 animate-pulse rounded-md bg-slate-100" />
            ) : (
              <span className="text-lg font-semibold leading-6 tabular-nums text-slate-900 sm:text-xl">
                {item.value ?? "—"}
              </span>
            )}

            <div
              role="tooltip"
              className="pointer-events-none absolute left-3 right-3 top-full z-30 mt-1 translate-y-1 rounded-xl border border-slate-200 bg-white p-3.5 opacity-0 shadow-lg transition-all duration-150 group-hover/row:translate-y-0 group-hover/row:opacity-100 max-sm:group-focus/row:translate-y-0 max-sm:group-focus/row:opacity-100 sm:group-focus-visible/row:translate-y-0 sm:group-focus-visible/row:opacity-100"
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