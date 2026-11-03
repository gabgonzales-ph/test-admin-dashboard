"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, FileText } from "lucide-react";
import { t, SQD_CANONICAL } from "./content";
import { fmtDate, sqdTone, timeAgo, titleCase } from "../shared";

type Row = {
  id: number;
  control_no: string | null;
  created_at: string;
  transaction_date: string;
  client_type: string | null;
  sex: string | null;
  age: number | null;
  region: string | null;
    service: string | null;
  client_name: string | null;
  contact_no: string | null;
  email_address: string | null;
  cc1: number | null;
  cc2: number | null;
  cc3: number | null;
  comments: string | null;
} & Record<"sqd0" | "sqd1" | "sqd2" | "sqd3" | "sqd4" | "sqd5" | "sqd6" | "sqd7" | "sqd8", string | null>;

type Cursor = { created_at: string; id: number };

const pill = "inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset";
const SQD_ROWS = [
  ["sqd1", "Responsiveness"], ["sqd2", "Reliability"], ["sqd3", "Access and Facilities"],
  ["sqd4", "Communication"], ["sqd5", "Costs"], ["sqd6", "Integrity"],
  ["sqd7", "Assurance"], ["sqd8", "Outcome"],
] as const;

export function EntryLogs({
  dateFrom, dateTo, refreshKey,
}: { dateFrom: string; dateTo: string; refreshKey: number }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const reqId = useRef(0);

  const load = useCallback(
    async (after?: Cursor | null) => {
      const id = ++reqId.current;
      setLoading(true);
      setError(false);
      try {
const params = new URLSearchParams({ date_from: dateFrom, date_to: dateTo, limit: "20" });
// ...
[dateFrom, dateTo]
        if (after) {
          params.set("cursor_created_at", after.created_at);
          params.set("cursor_id", String(after.id));
        }
        const res = await fetch(`/api/csm-response/written/logs?${params.toString()}`);
        if (!res.ok) throw new Error();
        const json = await res.json();
        if (id !== reqId.current) return;
        const next: Row[] = json.data?.rows ?? [];
        setRows((prev) => (after ? [...prev, ...next] : next));
        setCursor(json.data?.next_cursor ?? null);
      } catch {
        if (id === reqId.current) setError(true);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [dateFrom, dateTo]
  );

  // Reload from the top when the month changes or a response was just saved.
  useEffect(() => {
    setOpen(null);
    load(null);
  }, [load, refreshKey]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.04)]">
      <header className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
        <FileText className="h-4 w-4 text-emerald-600" />
        <h3 className="text-sm font-semibold text-slate-900">Encoding Response Logs</h3>
      </header>

      {error && (
        <p role="alert" className="px-5 py-4 text-sm text-red-700">
          Couldn&apos;t load the responses.{" "}
          <button type="button" onClick={() => load(null)} className="font-medium underline underline-offset-2">Retry</button>
        </p>
      )}

      {!error && rows.length === 0 && !loading && (
        <p className="px-5 py-10 text-center text-sm text-slate-400">No encoded responses for this selection.</p>
      )}

      <ul className="max-h-[75vh] divide-y divide-slate-100 overflow-y-auto">
        {rows.map((r) => {
          const expanded = open === r.id;
          return (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => setOpen(expanded ? null : r.id)}
                aria-expanded={expanded}
                className="flex w-full items-start gap-3 px-5 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:bg-slate-50"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-sm font-semibold tabular-nums text-slate-900">{r.control_no ?? `#${r.id}`}</span>
                    <span className="shrink-0 text-[11px] text-slate-400">{timeAgo(r.created_at)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-600">{r.service}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span>{fmtDate(r.transaction_date)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{r.client_type ? titleCase(r.client_type) : "—"}</span>
                    <span className={`${pill} ${sqdTone(r.sqd0)}`}>SQD0: {r.sqd0 ?? "—"}</span>
                  </div>
                  {r.comments && !expanded && (
                    <p className="mt-1.5 truncate text-[11.5px] italic text-slate-400">&ldquo;{r.comments}&rdquo;</p>
                  )}
                </div>
                <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
              </button>

{expanded && (
  <div className="space-y-4 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-xs">
    <Group title="Respondent">
      <Item k="Name" v={r.client_name} />
      <Item k="Contact" v={r.contact_no} />
      <Item k="Email" v={r.email_address} />
      <Item k="Sex / Age" v={`${r.sex ? titleCase(r.sex) : "—"} / ${r.age ?? "—"}`} />
      <Item k="Region" v={r.region} />
    </Group>

    <Group title="Citizen's Charter">
      <Item k="CC1" v={t.cc1Options[(r.cc1 ?? 0) - 1]} />
      <Item k="CC2" v={t.cc2Options[(r.cc2 ?? 0) - 1]} />
      <Item k="CC3" v={t.cc3Options[(r.cc3 ?? 0) - 1]} />
    </Group>

    <Group title="Service quality">
      <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
        {SQD_ROWS.map(([k, label]) => (
          <li key={k} className="flex items-center justify-between gap-3 px-3 py-1.5">
            <span className="min-w-0 truncate text-slate-600">
              <span className="mr-1.5 font-medium uppercase text-slate-400">{k}</span>{label}
            </span>
            <span className={`${pill} ${sqdTone(r[k])} shrink-0`}>{r[k] ?? "—"}</span>
          </li>
        ))}
      </ul>
    </Group>

    {r.comments && (
      <Group title="Comments">
        <blockquote className="rounded-lg border-l-2 border-emerald-500 bg-white px-3 py-2 text-[12.5px] italic leading-relaxed text-slate-700 break-words">
          {r.comments}
        </blockquote>
      </Group>
    )}
  </div>
)}
            </li>
          );
        })}

        {loading && (
          <li className="space-y-2 px-5 py-4">
            {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded bg-slate-100" />)}
          </li>
        )}
      </ul>

      {cursor && !loading && (
        <div className="border-t border-slate-100 p-3 text-center">
          <button type="button" onClick={() => load(cursor)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
            Load more
          </button>
        </div>
      )}
    </section>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{title}</h4>
      <dl className="space-y-1">{children}</dl>
    </section>
  );
}

function Item({ k, v }: { k: string; v?: string | null }) {
  const empty = !v || v === "—";
  return (
    <div className="grid grid-cols-[4.5rem_1fr] gap-2">
      <dt className="text-slate-400">{k}</dt>
      <dd className={`break-words ${empty ? "text-slate-300" : "text-slate-700"}`}>{empty ? "—" : v}</dd>
    </div>
  );
}