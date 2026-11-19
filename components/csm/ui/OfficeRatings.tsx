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
  rows, loading, error, unassigned, dateFrom, dateTo,
}: {
  rows: RankingRow[];
  loading: boolean;
  error: boolean;
  unassigned: number; // responses with no office (legacy), excluded from the ranking
  dateFrom: string;
  dateTo: string;
  // No longer used: offices don't open a dashboard from this table. Kept optional so existing callers still compile.
  onSelectOffice?: (officeId: string) => void;
}) {
  const [sortKey, setSortKey] = useState<SortKey>("sqd0");
  const [asc, setAsc] = useState(false);
  // Phones: the one office row whose figures are open.
  const [openId, setOpenId] = useState<string | null>(null);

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
      title="Offices Ratings" 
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
        <>
          {/* Phones: rank and office only. Tap a row for its figures. Sorting is the select below. */}
          <div className="sm:hidden">
            <div className="mb-2 flex items-center gap-2">
              <label htmlFor="ranking-sort" className="sr-only">Sort by</label>
              <select
                id="ranking-sort"
                value={sortKey}
                onChange={(e) => { setSortKey(e.target.value as SortKey); setAsc(false); }}
                className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              >
                {COLUMNS.map((c) => (
                  <option key={c.key} value={c.key}>Sort by {c.label.charAt(0) + c.label.slice(1).toLowerCase()}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setAsc((v) => !v)}
                aria-label={asc ? "Sorted lowest first. Switch to highest first" : "Sorted highest first. Switch to lowest first"}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
              >
                {asc ? <ArrowUp className="h-4 w-4" aria-hidden="true" /> : <ArrowDown className="h-4 w-4" aria-hidden="true" />}
              </button>
            </div>

            <div className="flex border-b border-slate-200 pb-2 text-xs font-semibold text-slate-500">
              <span className="w-9 shrink-0">RANK</span>
              <span>OFFICE</span>
            </div>

            {loading ? (
              <div className="space-y-3 py-3">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="h-5 w-full animate-pulse rounded bg-slate-100" />
                ))}
              </div>
            ) : rows.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">No offices found</p>
            ) : (
              <>
                {display.map(({ row: r, rank }) => (
                  <MobileRankRow
                    key={r.office_id}
                    row={r}
                    rank={String(rank)}
                    open={openId === r.office_id}
                    onToggle={() => setOpenId((id) => (id === r.office_id ? null : r.office_id))}
                  />
                ))}
                {unranked.length > 0 && (
                  <p className="border-b border-slate-200 bg-slate-50/70 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Not ranked (fewer than {RANKING_MIN_RESPONSES} responses or no data)
                  </p>
                )}
                {unranked.map((r) => (
                  <MobileRankRow
                    key={r.office_id}
                    row={r}
                    rank="—"
                    muted
                    note={unrankedNote(r)}
                    open={openId === r.office_id}
                    onToggle={() => setOpenId((id) => (id === r.office_id ? null : r.office_id))}
                  />
                ))}
              </>
            )}
          </div>

          <div className="-mx-6 hidden overflow-x-auto px-6 sm:block">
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
                        <span className="font-medium text-slate-900">{r.office_name}</span>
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
                        <span className="font-medium text-slate-500">{r.office_name}</span>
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
        </>
      )}

      {!loading && !error && (
        <div className="mt-4 space-y-1 text-[11px] text-slate-400">
          <p>
            Rank follows the sorted column, highest first. Ties share a rank. Percentages use eligible answers only
            (N/A and unanswered excluded).
            <span className="sm:hidden"> Tap an office to see its figures.</span>
          </p>
          {unassigned > 0 && (
            <p>{unassigned} response{unassigned === 1 ? "" : "s"} without an office are counted in the totals but not listed here.</p>
          )}
        </div>
      )}
    </Card>
  );
}

/* ---------- One office row (phones) ---------- */

function MobileRankRow({
  row, rank, muted = false, note, open, onToggle,
}: {
  row: RankingRow;
  rank: string;
  muted?: boolean;
  note?: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="border-b border-slate-100">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`-mx-2 flex w-[calc(100%+1rem)] items-start gap-2 rounded-lg px-2 py-3 text-left focus:outline-none focus-visible:bg-slate-50 ${
          open ? "bg-slate-50" : ""
        }`}
      >
        <span className={`w-7 shrink-0 text-sm font-semibold tabular-nums ${muted ? "text-slate-400" : "text-slate-900"}`}>
          {rank}
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-sm font-medium ${muted ? "text-slate-500" : "text-slate-900"}`}>
            {row.office_name}
          </span>
          {note && <span className="block text-[11px] text-slate-400">{note}</span>}
        </span>
      </button>

      {open && (
        <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-slate-50 px-3 py-3 text-xs">
          <div>
            <dt className="text-[11px] font-medium text-slate-400">SQD0</dt>
            <dd className="mt-0.5">
              {muted ? (
                <span className="tabular-nums text-slate-500">{fmtPct(row.sqd0)}</span>
              ) : (
                <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(row.sqd0)}`}>
                  {fmtPct(row.sqd0)}
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">Responses</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-slate-800">{row.total_responses}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">Awareness</dt>
            <dd className="mt-0.5 tabular-nums text-slate-800">{fmtPct(row.awareness)}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">Visibility</dt>
            <dd className="mt-0.5 tabular-nums text-slate-800">{fmtPct(row.visibility)}</dd>
          </div>
          <div>
            <dt className="text-[11px] font-medium text-slate-400">Helpfulness</dt>
            <dd className="mt-0.5 tabular-nums text-slate-800">{fmtPct(row.helpfulness)}</dd>
          </div>
        </dl>
      )}
    </div>
  );
}