"use client";

import { ClipboardCheck } from "lucide-react";
import { Card, SkeletonRows, EmptyRow } from "../ui/tables";
import { SQD_COLUMNS, SQD_LABELS, fmtPct, fmtPct2, ratingTone, type CSMStats } from "../shared";

type SqdRow = CSMStats["sqd"][number];

const TH = "sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 text-xs font-semibold text-slate-500";

function SqdTableShell({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="-mx-6 overflow-x-auto px-6">
      <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className={`${TH} pr-6 text-left`}>DIMENSION</th>
            {SQD_COLUMNS.map((c) => (
              <th key={c.key} scope="col" className={`${TH} px-3 text-right`}>{c.label}</th>
            ))}
            <th scope="col" className={`${TH} px-3 text-right`}>TOTAL</th>
            <th scope="col" className={`${TH} pl-3 text-right`}>OVERALL (%)</th>
          </tr>
        </thead>
        <tbody>{children}</tbody>
        {footer}
      </table>
    </div>
  );
}

function RatingPill({ value, children }: { value: number | null; children: React.ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(value)}`}>
      {children}
    </span>
  );
}

function SqdDataRow({ row, className }: { row: SqdRow; className: string }) {
  return (
    <tr className={className}>
      <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">{SQD_LABELS[row.dim] ?? row.dim}</td>
      {SQD_COLUMNS.map((c) => (
        <td key={c.key} className="border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600">{row[c.key] as number}</td>
      ))}
      <td className="border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700">{row.total}</td>
      <td className="border-b border-slate-100 py-3 pl-3 text-right">
        <RatingPill value={row.overall_rating}>{fmtPct(row.overall_rating)}</RatingPill>
      </td>
    </tr>
  );
}

export function Sqd0Card({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  const row = (stats?.sqd ?? []).find((r) => r.dim === "sqd0");

  return (
    <Card title="Service Quality Dimension 0" icon={ClipboardCheck}>
      <SqdTableShell>
        {loading ? (
          <SkeletonRows cols={9} rows={1} />
        ) : !row ? (
          <EmptyRow cols={9} label="No data yet" />
        ) : (
          <SqdDataRow row={row} className="bg-slate-50/70" />
        )}
      </SqdTableShell>
    </Card>
  );
}

export function Sqd18Card({ stats, loading }: { stats: CSMStats | null; loading: boolean }) {
  const rows = (stats?.sqd ?? []).filter((r) => r.dim !== "sqd0");
  const sum = (key: (typeof SQD_COLUMNS)[number]["key"] | "total") =>
    rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

  const footer = (
    <tfoot>
      <tr>
        <td className="border-t-2 border-slate-300 py-3 pr-6 font-semibold text-slate-900">TOTAL OVERALL SCORE</td>
        {SQD_COLUMNS.map((c) => (
          <td key={c.key} className="border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
            {loading ? null : sum(c.key)}
          </td>
        ))}
        <td className="border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
          {loading ? null : sum("total")}
        </td>
        <td className="border-t-2 border-slate-300 py-3 pl-3 text-right">
          {loading ? null : (
            <RatingPill value={stats?.sqd1_8_overall_score ?? null}>
              {fmtPct2(stats?.sqd1_8_overall_score ?? null)}
            </RatingPill>
          )}
        </td>
      </tr>
    </tfoot>
  );

  return (
    <Card title="Service Quality Dimensions 1-8" icon={ClipboardCheck}>
      <SqdTableShell footer={footer}>
        {loading ? (
          <SkeletonRows cols={9} rows={4} />
        ) : rows.length === 0 ? (
          <EmptyRow cols={9} label="No SQD data yet" />
        ) : (
          rows.map((r) => <SqdDataRow key={r.dim} row={r} className="group hover:bg-slate-50" />)
        )}
      </SqdTableShell>
    </Card>
  );
}
