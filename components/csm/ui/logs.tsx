"use client";

import { Fragment, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight, List } from "lucide-react";
import { Card, EmptyRow, SkeletonRows } from "@/components/csm/ui/tables";
import {
  CC1_LABELS,
  CC2_LABELS,
  CC3_LABELS,
  SQD_LABELS,
  fmtDate,
  getCurrentYear,
  sqdTone,
  titleCase,
  type LogRowData,
} from "../shared";

const fmtCreatedAt = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })
    .format(new Date(iso));

/* ---------- Recent responses (in-page table view, like the office ranking) ---------- */

export function LogsView({
  rows, loading, error, hasMore, showOffice, dateFrom, dateTo, onLoadMore,
}: {
  rows: LogRowData[];
  loading: boolean;
  error: boolean;
  hasMore: boolean;
  showOffice: boolean;
  dateFrom: string;
  dateTo: string;
  onLoadMore: () => void;
}) {
  const [openId, setOpenId] = useState<number | null>(null);
  const colCount = 5 + (showOffice ? 1 : 0);

  const th = "border-b border-slate-200 py-2.5 pr-4 text-left text-xs font-semibold text-slate-500";

  // Default view = the whole current year. The server then also lists responses that were
  // encoded this year but dated in an earlier year, so explain them when they show up.
  const thisYear = getCurrentYear();
  const isDefaultRange = dateFrom === `${thisYear}-01-01` && dateTo === `${thisYear}-12-31`;
  const hasEarlierYear = rows.some((r) => !r.transaction_date.startsWith(String(thisYear)));

  return (
    <Card
      title="CSM Responses Logs"
      icon={List}
    >
      {error && (
        <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          Couldn&apos;t load responses. Try again.
        </p>
      )}

      {/* Phones: control no. and SQD0 only. Tap a row for the full details. */}
      <div className="sm:hidden">
        <div className="flex justify-between border-b border-slate-200 pb-2 text-xs font-semibold text-slate-500">
          <span>CONTROL NO.</span>
          <span>SQD0</span>
        </div>
        {!error && !loading && rows.length === 0 && (
          <p className="py-8 text-center text-sm text-slate-400">No responses in this range.</p>
        )}
        {rows.map((row) => (
          <LogMobileRow
            key={row.id}
            row={row}
            showOffice={showOffice}
            flagEarlierYear={isDefaultRange}
            open={openId === row.id}
            onToggle={() => setOpenId((id) => (id === row.id ? null : row.id))}
          />
        ))}
        {loading && (
          <div className="space-y-3 py-3">
            {[...Array(rows.length === 0 ? 6 : 3)].map((_, i) => (
              <div key={i} className="h-5 w-full animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        )}
      </div>

      <div className="-mx-6 hidden overflow-x-auto px-6 sm:block">
        <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className={th}>CONTROL NO.</th>
              {showOffice && <th scope="col" className={th}>OFFICE</th>}
              <th scope="col" className={th}>SERVICE AVAILED</th>
              <th scope="col" className={th}>CLIENT TYPE</th>
              <th scope="col" className={th}>OVERALL SATISFACTION (SQD0)</th>
              <th scope="col" className={`${th} pr-0`}>TRANSACTION DATE</th>
            </tr>
          </thead>
          <tbody>
            {!error && !loading && rows.length === 0 && <EmptyRow cols={colCount} label="No responses in this range." />}

            {rows.map((row) => (
              <LogRow
                key={row.id}
                row={row}
                showOffice={showOffice}
                colCount={colCount}
                flagEarlierYear={isDefaultRange}
                open={openId === row.id}
                onToggle={() => setOpenId((id) => (id === row.id ? null : row.id))}
              />
            ))}

            {loading && <SkeletonRows cols={colCount} rows={rows.length === 0 ? 6 : 3} />}
          </tbody>
        </table>
      </div>

      {hasMore && !loading && (
        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={onLoadMore}
            className="rounded-lg border border-slate-200 px-4 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            Load more
          </button>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <p className="mt-4 text-[11px] text-slate-400"><span className="sm:hidden">Tap</span><span className="hidden sm:inline">Click</span> a response to see the full details.</p>
      )}
      {!loading && !error && isDefaultRange && hasEarlierYear && (
        <p className="mt-1 text-[11px] text-slate-400">
          Includes responses dated in earlier years that were encoded this year.
        </p>
      )}
    </Card>
  );
}

/* ---------- One response row ---------- */

function LogRow({
  row, showOffice, colCount, flagEarlierYear, open, onToggle,
}: {
  row: LogRowData;
  showOffice: boolean;
  colCount: number;
  // Only the default view (whole current year) mixes in earlier-year rows, so only it shows the chip.
  flagEarlierYear: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const sqd0 = row.sqd0 === "Not Applicable" ? "N/A" : row.sqd0;
  const cell = "border-b border-slate-100 py-3 pr-4 align-top";
  const detailsId = `csm-log-${row.id}`;
  const reduceMotion = useReducedMotion();
  const earlierYear = flagEarlierYear && !row.transaction_date.startsWith(String(getCurrentYear()));

  return (
    <Fragment>
      <tr
        onClick={onToggle}
        className={`cursor-pointer hover:bg-slate-50 ${open ? "bg-slate-50/70" : ""}`}
      >
        <td className={cell}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggle(); }}
            aria-expanded={open}
            aria-controls={detailsId}
            className="inline-flex items-center gap-1.5 rounded text-left text-xs font-semibold tabular-nums text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
          >
            <ChevronRight
              className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? "rotate-90" : ""}`}
              aria-hidden="true"
            />
            {row.control_no ?? "No control no."}
          </button>
        </td>
        {showOffice && <td className={`${cell} text-slate-600`}>{row.office_name ?? "—"}</td>}
        <td className={`${cell} text-slate-700`}>{row.service ?? "—"}</td>
        <td className={cell}>
          {row.client_type ? (
            <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600">
              {titleCase(row.client_type)}
            </span>
          ) : (
            <span className="text-slate-400">—</span>
          )}
        </td>
        <td className={cell}>
          <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${sqdTone(row.sqd0)}`}>
            {sqd0 ?? "—"}
          </span>
        </td>
        <td className="border-b border-slate-100 py-3 align-top">
          <span className="text-xs text-slate-600">{fmtDate(row.transaction_date)}</span>
          {earlierYear && (
            <span
              title="Dated in an earlier year but encoded this year"
              className="ml-2 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
            >
              Late
            </span>
          )}
        </td>
      </tr>

      {/* Always mounted so the height can animate in and out; the content itself mounts only while open */}
      <tr id={detailsId}>
        <td colSpan={colCount} className="p-0">
          <AnimatePresence initial={false}>
            {open && (
              <motion.div
                key="details"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{
                  height: { duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] },
                  opacity: { duration: reduceMotion ? 0 : 0.2, ease: "easeOut" },
                }}
                className="overflow-hidden border-b border-slate-100 bg-slate-50/70"
              >
                <LogDetails row={row} showOffice={showOffice} earlierYear={earlierYear} />
              </motion.div>
            )}
          </AnimatePresence>
        </td>
      </tr>
    </Fragment>
  );
}

/* ---------- One response row (phones) ---------- */

function LogMobileRow({
  row, showOffice, flagEarlierYear, open, onToggle,
}: {
  row: LogRowData;
  showOffice: boolean;
  flagEarlierYear: boolean;
  open: boolean;
  onToggle: () => void;
}) {
  const sqd0 = row.sqd0 === "Not Applicable" ? "N/A" : row.sqd0;
  const detailsId = `csm-log-m-${row.id}`;
  const reduceMotion = useReducedMotion();
  const earlierYear = flagEarlierYear && !row.transaction_date.startsWith(String(getCurrentYear()));

  return (
    <div className="border-b border-slate-100">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={detailsId}
        className={`-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-3 text-left focus:outline-none focus-visible:bg-slate-50 ${
          open ? "bg-slate-50" : ""
        }`}
      >
        <span className="min-w-0 text-xs font-semibold tabular-nums text-slate-900">
          {row.control_no ?? "No control no."}
        </span>
        <span className={`inline-block shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${sqdTone(row.sqd0)}`}>
          {sqd0 ?? "—"}
        </span>
      </button>

      <div id={detailsId}>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              key="details"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{
                height: { duration: reduceMotion ? 0 : 0.28, ease: [0.22, 1, 0.36, 1] },
                opacity: { duration: reduceMotion ? 0 : 0.2, ease: "easeOut" },
              }}
              className="overflow-hidden"
            >
              <div className="mb-3 rounded-lg bg-slate-50/70">
                <LogDetails row={row} showOffice={showOffice} earlierYear={earlierYear} mobile />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ---------- Details panel body (shared by the table and phone rows) ---------- */

function LogDetails({
  row, showOffice, earlierYear, mobile = false,
}: {
  row: LogRowData;
  showOffice: boolean;
  earlierYear: boolean;
  // Phones only: also show the fields the collapsed row leaves out.
  mobile?: boolean;
}) {
  return (
                <div className={`space-y-5 pb-4 pt-3 text-xs ${mobile ? "px-3" : "px-5"}`}>
                  {mobile && (
                    <DetailGroup title="Response">
                      <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
                        <div className="col-span-2">
                          <Detail label="Service availed" value={row.service ?? "—"} />
                        </div>
                        <Detail label="Client type" value={row.client_type ? titleCase(row.client_type) : "—"} />
                        <Detail label="Transaction date" value={`${fmtDate(row.transaction_date)}${earlierYear ? " (Late)" : ""}`} />
                        {showOffice && (
                          <div className="col-span-2">
                            <Detail label="Office" value={row.office_name ?? "—"} />
                          </div>
                        )}
                      </dl>
                    </DetailGroup>
                  )}

                  {/* Respondent */}
                  <DetailGroup title="Respondent">
                    <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-3">
                      <Detail label="Name" value={row.client_name ?? "—"} />
                      <Detail label="Contact No." value={row.contact_no ?? "—"} />
                      <Detail label="Email" value={row.email_address ?? "—"} />
                      <Detail label="Sex · Age" value={`${row.sex ? titleCase(row.sex) : "—"} · ${row.age ?? "—"}`} />
                      <Detail label="Region" value={row.region ?? "—"} />
                    </dl>
                  </DetailGroup>

                  {/* Ratings */}
                  <div className="grid gap-5 md:grid-cols-2 md:gap-8">
                    <DetailGroup title="Citizen's Charter">
                      <dl className="divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white px-3">
                        {([
                          ["CC1", row.cc1, CC1_LABELS],
                          ["CC2", row.cc2, CC2_LABELS],
                          ["CC3", row.cc3, CC3_LABELS],
                        ] as const).map(([k, v, labels]) => (
                          <div key={k} className="flex items-baseline gap-3 py-2">
                            <dt className="w-9 shrink-0 font-medium text-slate-500">{k}</dt>
                            <dd className="min-w-0 text-slate-800">{v != null ? labels[String(v)] ?? v : "—"}</dd>
                          </div>
                        ))}
                      </dl>
                    </DetailGroup>

                    <DetailGroup title="Service quality">
                      <dl className="divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white px-3">
                        {(["sqd1", "sqd2", "sqd3", "sqd4", "sqd5", "sqd6", "sqd7", "sqd8"] as const).map((k) => (
                          <div key={k} className="flex items-baseline justify-between gap-3 py-2">
                            <dt className="text-slate-600">{SQD_LABELS[k]}</dt>
                            <dd className="shrink-0 font-medium text-slate-900">{row[k] ?? "—"}</dd>
                          </div>
                        ))}
                      </dl>
                    </DetailGroup>
                  </div>

                  {/* Comment */}
                  <DetailGroup title="Comment">
                    <p className="whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm leading-relaxed text-slate-700">
                      {row.comments || <span className="text-slate-400">No comment</span>}
                    </p>
                  </DetailGroup>

                  <p className="text-right text-[11px] text-slate-400">Created at {fmtCreatedAt(row.created_at)}</p>
                </div>
  );
}

function DetailGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-400">{title}</h4>
      {children}
    </section>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-medium text-slate-400">{label}</dt>
      <dd className="break-words text-slate-800">{value}</dd>
    </div>
  );
}