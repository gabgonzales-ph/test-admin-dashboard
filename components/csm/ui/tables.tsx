"use client";

import { useEffect, useRef, useState } from "react";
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
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.04)] sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-5">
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

// Below sm, true when the viewport is phone-sized. Starts false so server and first client render match.
export function useIsMobile() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return mobile;
}

type RowKey = number | "total";

// From sm up: the full table (external, internal, total, overall).
// Below sm: label, total and overall only. Tapping a row opens a small preview under it with the
// external and internal counts. Only one preview is open at a time; a tap elsewhere or Escape closes it.
export function DemoTable({
  label, rows, loading,
}: { label: string; rows: (string | number)[][]; loading: boolean }) {
  const totalExt = rows.reduce((s, r) => s + (r[1] as number), 0);
  const totalInt = rows.reduce((s, r) => s + (r[2] as number), 0);
  const totalAll = rows.reduce((s, r) => s + (r[3] as number), 0);
  const pcts = distributePct(rows.map((r) => r[3] as number));
  const totalPct = totalAll === 0 ? "0.00%" : "100.00%"; // sum of pcts by construction

  const isMobile = useIsMobile();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<RowKey | null>(null);
  const [tipTop, setTipTop] = useState(0);

  useEffect(() => {
    if (active === null) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setActive(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActive(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [active]);

  // Leaving the phone layout (rotation, resize) closes any open preview.
  useEffect(() => {
    if (!isMobile) setActive(null);
  }, [isMobile]);

  const toggle = (key: RowKey, rowEl: HTMLElement) => {
    if (active === key) {
      setActive(null);
      return;
    }
    const wrap = wrapRef.current?.getBoundingClientRect();
    if (wrap) setTipTop(rowEl.getBoundingClientRect().bottom - wrap.top + 4);
    setActive(key);
  };

  // Props that make a row tappable on phones only.
  const rowProps = (key: RowKey) =>
    isMobile
      ? {
          tabIndex: 0,
          "aria-expanded": active === key,
          onClick: (e: React.MouseEvent<HTMLTableRowElement>) => toggle(key, e.currentTarget),
          onKeyDown: (e: React.KeyboardEvent<HTMLTableRowElement>) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggle(key, e.currentTarget);
            }
          },
        }
      : {};

  const tap = "max-sm:cursor-pointer max-sm:focus:outline-none max-sm:focus-visible:bg-slate-50";

  const preview =
    active === null
      ? null
      : active === "total"
        ? { title: "Total", ext: totalExt, int: totalInt, all: totalAll }
        : { title: String(rows[active]?.[0] ?? ""), ext: rows[active]?.[1], int: rows[active]?.[2], all: rows[active]?.[3] };

  return (
    <div className="py-5 first:pt-0 last:pb-0">
      {/* With data, the label sits in the header row next to TOTAL / OVERALL. Loading and empty
          states have no table, so they keep a standalone label. */}
      {(loading || rows.length === 0) && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      )}
      {loading ? (
        <div className="space-y-2 py-1">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-5 w-full animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="py-4 text-sm text-slate-400">No data</p>
      ) : (
        <div ref={wrapRef} className="relative">
          <table className="w-full table-fixed text-sm">
            <colgroup>
              <col className="w-[44%] sm:w-[30%]" />
              <col className="hidden sm:table-column sm:w-[17.5%]" />
              <col className="hidden sm:table-column sm:w-[17.5%]" />
              <col className="w-[24%] sm:w-[17.5%]" />
              <col className="w-[32%] sm:w-[17.5%]" />
            </colgroup>
            <thead>
              <tr className="text-xs text-slate-400">
                <th scope="col" className="pb-2 text-left font-semibold uppercase tracking-wide text-slate-500">{label}</th>
                <th scope="col" className="hidden pb-2 text-right font-medium sm:table-cell">EXTERNAL</th>
                <th scope="col" className="hidden pb-2 text-right font-medium sm:table-cell">INTERNAL</th>
                <th scope="col" className="pb-2 text-right font-medium">TOTAL</th>
                <th scope="col" className="pb-2 text-right font-medium">OVERALL (%)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr
                  key={i}
                  {...rowProps(i)}
                  className={`hover:bg-slate-50 ${tap} ${active === i ? "bg-slate-50" : ""}`}
                >
                  <td className="py-1.5 text-slate-700 max-sm:py-2.5">{r[0]}</td>
                  <td className="hidden py-1.5 text-right tabular-nums text-slate-600 sm:table-cell">{r[1]}</td>
                  <td className="hidden py-1.5 text-right tabular-nums text-slate-600 sm:table-cell">{r[2]}</td>
                  <td className="py-1.5 text-right font-medium tabular-nums text-slate-900 max-sm:py-2.5">{r[3]}</td>
                  <td className="py-1.5 text-right tabular-nums text-slate-500 max-sm:py-2.5">{pcts[i]}</td>
                </tr>
              ))}
              <tr
                {...rowProps("total")}
                className={`border-t border-slate-200 ${tap} ${active === "total" ? "bg-slate-50" : ""}`}
              >
                <td className="py-1.5 font-semibold text-slate-900 max-sm:py-2.5">TOTAL</td>
                <td className="hidden py-1.5 text-right font-semibold tabular-nums text-slate-900 sm:table-cell">{totalExt}</td>
                <td className="hidden py-1.5 text-right font-semibold tabular-nums text-slate-900 sm:table-cell">{totalInt}</td>
                <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900 max-sm:py-2.5">{totalAll}</td>
                <td className="py-1.5 text-right font-semibold tabular-nums text-slate-900 max-sm:py-2.5">{totalPct}</td>
              </tr>
            </tbody>
          </table>

          {/* Phone-only preview, anchored under the tapped row */}
          {isMobile && preview && (
            <div
              role="status"
              style={{ top: tipTop }}
              className="absolute right-0 z-30 w-56 max-w-full rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg"
            >
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{preview.title}</p>
              <ul className="space-y-1">
                <li className="flex items-baseline justify-between gap-3 text-xs text-slate-600">
                  <span>External</span>
                  <span className="tabular-nums text-slate-900">{preview.ext}</span>
                </li>
                <li className="flex items-baseline justify-between gap-3 text-xs text-slate-600">
                  <span>Internal</span>
                  <span className="tabular-nums text-slate-900">{preview.int}</span>
                </li>
              </ul>
              <div className="mt-2 flex items-baseline justify-between border-t border-slate-200 pt-2 text-xs font-semibold text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">{preview.all}</span>
              </div>
            </div>
          )}
        </div>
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