"use client";

import { motion } from "framer-motion";
import { distributePct } from "../shared";

/* ---------- Card shell ---------- */

export function Card({
  title, icon: Icon, action, children,
}: { title: string; icon: React.ElementType; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
          <Icon className="h-4 w-4 text-emerald-600" />
          {title}
        </h3>
        {action}
      </div>
      {children}
    </motion.div>
  );
}

/* ---------- Demographic table ---------- */

export function DemoTable({
  label, rows, loading,
}: { label: string; rows: (string | number)[][]; loading: boolean }) {
  const totalExt = rows.reduce((s, r) => s + (r[1] as number), 0);
  const totalInt = rows.reduce((s, r) => s + (r[2] as number), 0);
  const totalAll = rows.reduce((s, r) => s + (r[3] as number), 0);
  const pcts = distributePct(rows.map((r) => r[3] as number));
  const totalPct = totalAll === 0 ? "0.00%" : "100.00%"; // sum of pcts by construction

  return (
    <div className="py-5 first:pt-0 last:pb-0">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      {loading ? (
        <div className="space-y-2 py-1">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-5 w-full animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="py-4 text-sm text-slate-400">No data</p>
      ) : (
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[30%]" />
            <col className="w-[17.5%]" />
            <col className="w-[17.5%]" />
            <col className="w-[17.5%]" />
            <col className="w-[17.5%]" />
          </colgroup>
          <thead>
            <tr className="text-xs text-slate-400">
              <th scope="col" className="pb-2 text-left font-medium">&nbsp;</th>
              <th scope="col" className="pb-2 text-right font-medium">EXTERNAL</th>
              <th scope="col" className="pb-2 text-right font-medium">INTERNAL</th>
              <th scope="col" className="pb-2 text-right font-medium">TOTAL</th>
              <th scope="col" className="pb-2 text-right font-medium">OVERALL (%)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="hover:bg-slate-50">
                <td className="py-1.5 text-slate-700">{r[0]}</td>
                <td className="py-1.5 text-right tabular-nums text-slate-600">{r[1]}</td>
                <td className="py-1.5 text-right tabular-nums text-slate-600">{r[2]}</td>
                <td className="py-1.5 text-right font-medium tabular-nums text-slate-900">{r[3]}</td>
                <td className="py-1.5 text-right tabular-nums text-slate-500">{pcts[i]}</td>
              </tr>
            ))}
            <tr className="border-t border-slate-200">
              <td className="py-1.5 font-semibold text-slate-900">TOTAL</td>
              <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">{totalExt}</td>
              <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">{totalInt}</td>
              <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">{totalAll}</td>
              <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900">{totalPct}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}

/* ---------- Citizen's Charter table ---------- */

export function CCTable({
  heading, rows, labels, loading, excluded, showExcludedNote = true,
}: {
  heading: string;
  rows: { code: string; n: number }[];
  labels: Record<string, string>;
  loading: boolean;
  excluded: string[];
  // CC2/CC3 N/A is already counted under CC1 ("did not know / did not see a CC"),
  // so those tables hide the note to avoid showing the same people twice.
  showExcludedNote?: boolean;
}) {
  // N/A and no-answer rows are left out of the list, the total and the percentages.
  const eligible = rows.filter((r) => !excluded.includes(r.code));
  const hidden = rows
    .filter((r) => excluded.includes(r.code))
    .reduce((sum, r) => sum + r.n, 0);
  const total = eligible.reduce((sum, r) => sum + r.n, 0);
  const pcts = distributePct(eligible.map((r) => r.n));

  return (
    <div className="flex flex-col px-0 py-4 first:pl-0 last:pr-0 md:px-5 md:py-0">
      <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">{heading}</p>
      {loading ? (
        <div className="space-y-3 py-1">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-6 w-full animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : eligible.length === 0 ? (
        <p className="py-4 text-sm text-slate-400">No data</p>
      ) : (
        <div className="flex flex-1 flex-col">
          <div className="space-y-2.5">
            {eligible.map((r, i) => {
              const p = total === 0 ? 0 : (r.n / total) * 100;
              return (
                <div key={r.code}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs leading-tight text-slate-600">{labels[r.code] ?? r.code}</span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-900">
                      {r.n} <span className="font-normal text-slate-400">({pcts[i]})</span>
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${p}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pinned to the bottom so the TOTAL rows line up across CC1, CC2 and CC3 */}
          <div className="mt-auto pt-3">
            {showExcludedNote && hidden > 0 && (
              <p className="mb-2 text-[11px] text-slate-400">{hidden} N/A or unanswered excluded</p>
            )}
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
              <span className="text-xs font-semibold text-slate-900">TOTAL</span>
              <span className="text-xs font-semibold tabular-nums text-slate-900">
                {total} <span className="font-normal text-slate-500">({total === 0 ? "0.00%" : "100.00%"})</span>
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Shared table states ---------- */

export function SkeletonRows({ cols, rows }: { cols: number; rows: number }) {
  return (
    <>
      {[...Array(rows)].map((_, i) => (
        <tr key={i}>
          {[...Array(cols)].map((_, j) => (
            <td key={j} className="border-b border-slate-100 py-2.5 px-2">
              <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function EmptyRow({ cols, label }: { cols: number; label: string }) {
  return (
    <tr>
      <td colSpan={cols} className="py-10 text-center text-sm text-slate-400">
        {label}
      </td>
    </tr>
  );
}