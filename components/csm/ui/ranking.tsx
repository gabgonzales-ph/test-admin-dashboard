"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Podium } from "lucide-react";
import { Card, EmptyRow, SkeletonRows } from "./tables";
import {
  RANKING_MIN_RESPONSES,
  fmtDate,
  fmtPct,
  ratingTone,
  type RankingRow,
} from "../shared";

type SortKey = "sqd0" | "awareness" | "visibility" | "helpfulness" | "total_responses";

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: "awareness", label: "AWARENESS" },
  { key: "visibility", label: "VISIBILITY" },
  { key: "helpfulness", label: "HELPFULNESS" },
  { key: "sqd0", label: "SQD0" },
  { key: "total_responses", label: "RESPONSES" },
];

export function RankingView({
  rows, loading, error, unassigned, dateFrom, dateTo, onSelectOffice,
}: {
  rows: RankingRow[];
  loading: boolean;
  error: boolean;
  unassigned: number; // responses with no office (legacy), excluded from the ranking
  dateFrom: string;
  dateTo: string;
  onSelectOffice: (officeId: string) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("sqd0");
  const [asc, setAsc] = useState(false);

  const { display, unranked } = useMemo(() => {
    const val = (r: RankingRow) => r[sortKey];
    const isRanked = (r: RankingRow) =>
      r.total_responses >= RANKING_MIN_RESPONSES && val(r) !== null;

    // Best first: highest value, then more responses, then name.
    const ranked = rows
      .filter(isRanked)
      .sort(
        (a, b) =>
          (val(b) as number) - (val(a) as number) ||
          b.total_responses - a.total_responses ||
          a.office_name.localeCompare(b.office_name)
      );

    // Standard competition ranking: 1, 1, 3
    const withRank: { row: RankingRow; rank: number }[] = [];
    ranked.forEach((row, i) => {
      const tied = i > 0 && val(row) === val(ranked[i - 1]);
      withRank.push({ row, rank: tied ? withRank[i - 1].rank : i + 1 });
    });

    const unranked = rows
      .filter((r) => !isRanked(r))
      .sort(
        (a, b) => b.total_responses - a.total_responses || a.office_name.localeCompare(b.office_name)
      );

    return { display: asc ? [...withRank].reverse() : withRank, unranked };
  }, [rows, sortKey, asc]);

  const onSort = (key: SortKey) => {
    if (key === sortKey) setAsc((v) => !v);
    else {
      setSortKey(key);
      setAsc(false);
    }
  };

  const unrankedNote = (r: RankingRow) =>
    r.total_responses === 0 ? "No responses"
    : r.total_responses < RANKING_MIN_RESPONSES ? "Low sample"
    : "No data";

  const cell = "border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600";

  return (
    <Card
      title="Offices Response Hierarchy" 
      icon={Podium}
      action={
        <span className="text-xs text-slate-400">
          {fmtDate(dateFrom)} – {fmtDate(dateTo)}
        </span>
      }
    >
      {error ? (
        <p role="alert" className="py-6 text-center text-sm text-red-700">
          Couldn&apos;t load the office ranking. Please try again.
        </p>
      ) : (
        <div className="-mx-6 overflow-x-auto px-6">
          <table className="w-full min-w-[820px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="w-16 border-b border-slate-200 py-2.5 pr-3 text-left text-xs font-semibold text-slate-500">
                  RANK
                </th>
                <th scope="col" className="border-b border-slate-200 py-2.5 pr-6 text-left text-xs font-semibold text-slate-500">
                  OFFICE
                </th>
                {COLUMNS.map((c) => {
                  const active = sortKey === c.key;
                  return (
                    <th
                      key={c.key}
                      scope="col"
                      aria-sort={active ? (asc ? "ascending" : "descending") : "none"}
                      className="border-b border-slate-200 px-3 py-2.5 text-right text-xs font-semibold text-slate-500"
                    >
                      <button
                        type="button"
                        onClick={() => onSort(c.key)}
                        className={`inline-flex items-center gap-1 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 ${
                          active ? "text-slate-900" : "hover:text-slate-700"
                        }`}
                      >
                        {c.label}
                        {active ? (
                          asc ? <ArrowUp className="h-3 w-3" aria-hidden="true" /> : <ArrowDown className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ChevronsUpDown className="h-3 w-3 text-slate-300" aria-hidden="true" />
                        )}
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonRows cols={7} rows={6} />
              ) : rows.length === 0 ? (
                <EmptyRow cols={7} label="No offices found" />
              ) : (
                <>
                  {display.map(({ row: r, rank }) => (
                    <tr key={r.office_id} className="hover:bg-slate-50">
                      <td className="border-b border-slate-100 py-3 pr-3 font-semibold tabular-nums text-slate-900">{rank}</td>
                      <td className="border-b border-slate-100 py-3 pr-6">
                        <OfficeButton row={r} onSelect={onSelectOffice} />
                      </td>
                      <td className={cell}>{fmtPct(r.awareness)}</td>
                      <td className={cell}>{fmtPct(r.visibility)}</td>
                      <td className={cell}>{fmtPct(r.helpfulness)}</td>
                      <td className="border-b border-slate-100 px-3 py-3 text-right">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.sqd0)}`}>
                          {fmtPct(r.sqd0)}
                        </span>
                      </td>
                      <td className={`${cell} font-medium text-slate-700`}>{r.total_responses}</td>
                    </tr>
                  ))}

                  {unranked.length > 0 && (
                    <tr>
                      <td colSpan={7} className="border-b border-slate-200 bg-slate-50/70 px-0 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Not ranked (fewer than {RANKING_MIN_RESPONSES} responses or no data)
                      </td>
                    </tr>
                  )}
                  {unranked.map((r) => (
                    <tr key={r.office_id} className="text-slate-400 hover:bg-slate-50">
                      <td className="border-b border-slate-100 py-3 pr-3">—</td>
                      <td className="border-b border-slate-100 py-3 pr-6">
                        <OfficeButton row={r} onSelect={onSelectOffice} muted />
                        <span className="ml-2 text-[11px]">{unrankedNote(r)}</span>
                      </td>
                      <td className={cell}>{fmtPct(r.awareness)}</td>
                      <td className={cell}>{fmtPct(r.visibility)}</td>
                      <td className={cell}>{fmtPct(r.helpfulness)}</td>
                      <td className={cell}>{fmtPct(r.sqd0)}</td>
                      <td className={cell}>{r.total_responses}</td>
                    </tr>
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && (
        <div className="mt-4 space-y-1 text-[11px] text-slate-400">
          <p>
            Rank follows the sorted column, highest first. Ties share a rank. Percentages use eligible answers only
            (N/A and unanswered excluded). Click an office to open its dashboard.
          </p>
          {unassigned > 0 && (
            <p>{unassigned} response{unassigned === 1 ? "" : "s"} without an office are counted in the totals but not listed here.</p>
          )}
        </div>
      )}
    </Card>
  );
}

function OfficeButton({
  row, onSelect, muted,
}: { row: RankingRow; onSelect: (id: string) => void; muted?: boolean }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(row.office_id)}
      title="Open this office's dashboard"
      className={`rounded text-left font-medium hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 ${
        muted ? "text-slate-500" : "text-slate-900"
      }`}
    >
      {row.office_name}
    </button>
  );
}