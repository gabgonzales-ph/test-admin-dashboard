"use client";

import { useEffect, useRef, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { Card, EmptyRow, useIsMobile } from "../ui/tables";
import { SQD_COLUMNS, SQD_LABELS, fmtPct, fmtPct2, ratingTone, type CSMStats } from "../shared";

type SqdRow = CSMStats["sqd"][number];
type ColKey = (typeof SQD_COLUMNS)[number]["key"];

const TH = "sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-500";
// Columns that only show from sm up. Phones show DIMENSION and OVERALL; the rest is in the tap preview.
const WIDE = "hidden sm:table-cell";

function RatingPill({ value, children }: { value: number | null; children: React.ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(value)}`}>
      {children}
    </span>
  );
}

function SkeletonRows({ rows }: { rows: number }) {
  const cell = (hidden: boolean, k: number) => (
    <td key={k} className={`border-b border-slate-100 px-2 py-2.5 ${hidden ? WIDE : ""}`}>
      <div className="h-4 w-full animate-pulse rounded bg-slate-100" />
    </td>
  );
  return (
    <>
      {[...Array(rows)].map((_, i) => (
        <tr key={i}>
          {[...Array(SQD_COLUMNS.length + 3)].map((_, j) =>
            cell(j > 0 && j < SQD_COLUMNS.length + 2, j),
          )}
        </tr>
      ))}
    </>
  );
}

// Everything the phone preview shows for a row: each rating column, stacked, then the total.
type Preview = { title: string; lines: { label: string; value: number }[]; total: number };

// Reads one data row. `Number(...)` keeps the preview safe if a count is missing.
function rowPreview(row: SqdRow): Preview {
  return {
    title: SQD_LABELS[row.dim] ?? row.dim,
    lines: SQD_COLUMNS.map((c) => ({ label: c.label, value: Number(row[c.key]) || 0 })),
    total: Number(row.total) || 0,
  };
}

type Footer = {
  label: string;
  sums: Record<ColKey, number>;
  total: number;
  overall: number | null;
};

// One table, one open preview. From sm up it is the full table (scrolls sideways if needed).
// Below sm it shows DIMENSION and OVERALL; tapping a row opens a preview under it with the other
// columns stacked. A tap elsewhere or Escape closes it.
function SqdTable({
  rows, loading, skeletonRows, emptyLabel, rowClass, footer,
}: {
  rows: SqdRow[];
  loading: boolean;
  skeletonRows: number;
  emptyLabel: string;
  rowClass: string;
  footer?: Footer;
}) {
  const isMobile = useIsMobile();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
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

  useEffect(() => {
    if (!isMobile) setActive(null);
  }, [isMobile]);

  // A new data set (filters changed) invalidates the open preview.
  useEffect(() => setActive(null), [rows, loading]);

  const toggle = (key: string, rowEl: HTMLElement) => {
    if (active === key) {
      setActive(null);
      return;
    }
    const wrap = wrapRef.current?.getBoundingClientRect();
    if (wrap) setTipTop(rowEl.getBoundingClientRect().bottom - wrap.top + 4);
    setActive(key);
  };

  const rowProps = (key: string) =>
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

  let preview: Preview | null = null;
  if (active === "footer" && footer) {
    preview = {
      title: footer.label,
      lines: SQD_COLUMNS.map((c) => ({ label: c.label, value: footer.sums[c.key] })),
      total: footer.total,
    };
  } else if (active !== null) {
    const r = rows.find((x) => x.dim === active);
    if (r) preview = rowPreview(r);
  }

  return (
    <div ref={wrapRef} className="relative">
      {/* Only the scroll container clips; the preview is a sibling so it is never cut off. */}
      <div className="sm:-mx-6 sm:overflow-x-auto sm:px-6">
        <table className="w-full border-separate border-spacing-0 text-sm sm:min-w-[900px]">
          <thead>
            <tr>
              <th scope="col" className={`${TH} pr-6 text-left`}>DIMENSION</th>
              {SQD_COLUMNS.map((c) => (
                <th key={c.key} scope="col" className={`${TH} ${WIDE} px-3 text-right`}>{c.label}</th>
              ))}
              <th scope="col" className={`${TH} ${WIDE} px-3 text-right`}>TOTAL</th>
              <th scope="col" className={`${TH} pl-3 text-right`}>OVERALL (%)</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <SkeletonRows rows={skeletonRows} />
            ) : rows.length === 0 ? (
              <EmptyRow cols={SQD_COLUMNS.length + 3} label={emptyLabel} />
            ) : (
              rows.map((row) => (
                <tr
                  key={row.dim}
                  {...rowProps(row.dim)}
                  className={`${rowClass} ${tap} ${active === row.dim ? "bg-slate-50" : ""}`}
                >
                  <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">
                    {SQD_LABELS[row.dim] ?? row.dim}
                  </td>
                  {SQD_COLUMNS.map((c) => (
                    <td key={c.key} className={`${WIDE} border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600`}>
                      {row[c.key] as number}
                    </td>
                  ))}
                  <td className={`${WIDE} border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700`}>
                    {row.total}
                  </td>
                  <td className="border-b border-slate-100 py-3 pl-3 text-right">
                    <RatingPill value={row.overall_rating}>{fmtPct(row.overall_rating)}</RatingPill>
                  </td>
                </tr>
              ))
            )}
          </tbody>
          {footer && (
            <tfoot>
              <tr
                {...(loading ? {} : rowProps("footer"))}
                className={`${tap} ${active === "footer" ? "bg-slate-50" : ""}`}
              >
                <td className="border-t-2 border-slate-300 py-3 pr-6 font-semibold text-slate-900">{footer.label}</td>
                {SQD_COLUMNS.map((c) => (
                  <td key={c.key} className={`${WIDE} border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900`}>
                    {loading ? null : footer.sums[c.key]}
                  </td>
                ))}
                <td className={`${WIDE} border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900`}>
                  {loading ? null : footer.total}
                </td>
                <td className="border-t-2 border-slate-300 py-3 pl-3 text-right">
                  {loading ? null : (
                    <RatingPill value={footer.overall}>{fmtPct2(footer.overall)}</RatingPill>
                  )}
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      {/* Phone-only preview: the hidden columns, stacked, under the tapped row. */}
      {isMobile && preview && (
        <div
          role="status"
          style={{ top: tipTop }}
          className="absolute right-0 z-30 w-60 max-w-full rounded-xl border border-slate-200 bg-white p-3.5 shadow-lg"
        >
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{preview.title}</p>
          <ul className="space-y-1">
            {preview.lines.map((l) => (
              <li key={l.label} className="flex items-baseline justify-between gap-3 text-xs text-slate-600">
                <span>{l.label}</span>
                <span className="tabular-nums text-slate-900">{l.value}</span>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-baseline justify-between border-t border-slate-200 pt-2 text-xs font-semibold text-slate-900">
            <span>Total</span>
            <span className="tabular-nums">{preview.total}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function Sqd0Card({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  const row = (stats?.sqd ?? []).find((r) => r.dim === "sqd0");

  return (
    <Card title="Service Quality Dimension 0" icon={ClipboardCheck}>
      <SqdTable
        rows={row ? [row] : []}
        loading={loading}
        skeletonRows={1}
        emptyLabel="No data yet"
        rowClass="bg-slate-50/70"
      />
    </Card>
  );
}

export function Sqd18Card({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  const rows = (stats?.sqd ?? []).filter((r) => r.dim !== "sqd0");
  const sum = (key: ColKey | "total") => rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

  const footer: Footer = {
    label: "TOTAL OVERALL SCORE",
    sums: Object.fromEntries(SQD_COLUMNS.map((c) => [c.key, sum(c.key)])) as Record<ColKey, number>,
    total: sum("total"),
    overall: stats?.sqd1_8_overall_score ?? null,
  };

  return (
    <Card title="Service Quality Dimensions 1-8" icon={ClipboardCheck}>
      <SqdTable
        rows={rows}
        loading={loading}
        skeletonRows={4}
        emptyLabel="No SQD data yet"
        rowClass="group hover:bg-slate-50"
        footer={footer}
      />
    </Card>
  );
}