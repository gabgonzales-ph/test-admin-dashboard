"use client";

import { useEffect, useState, useCallback, useId, useMemo, useRef } from "react";
import { motion } from "framer-motion";
import {
  ClipboardCheck,
  Eye,
  EyeOff,
  Users2,
  X,
  Download,
  Search,
  Check,
} from "lucide-react";

interface Office {
  id: string;
  name: string;
  slug: string;
  services?: string[];
}

interface ArchiveYear {
  year: number;
  archived_at: string;
  total_responses: number;
}

interface GroupCount {
  external: number;
  internal: number;
  total: number;
}

interface AgeRow extends GroupCount { bucket: string }
interface SexRow extends GroupCount { sex: string }
interface CustomerTypeRow extends GroupCount { client_type: string }
interface CCRow { code: string; n: number }
interface SQDRow {
  dim: string;
  strongly_agree: number;
  agree: number;
  neutral: number;
  disagree: number;
  strongly_disagree: number;
  not_applicable: number;
  total: number;
  overall_rating: number | null;
}
interface ServiceRow {
  service: string;
  total_responses: number;
  overall_rating: number | null;
}

interface CSMStats {
  total_responses: number;
  offices_reporting: number;
  cc_awareness_pct: number | null;
  overall_satisfaction_pct: number | null;
  age: AgeRow[];
  sex: SexRow[];
  customer_type: CustomerTypeRow[];
  cc1: CCRow[];
  cc2: CCRow[];
  cc3: CCRow[];
  sqd: SQDRow[];
  sqd1_8_overall_score: number | null;
  services: ServiceRow[];
}

const AGE_LABELS: Record<string, string> = {
  "19_lower": "19 or lower",
  "20_34": "20–34",
  "35_49": "35–49",
  "50_64": "50–64",
  "65_higher": "65 or higher",
  unspecified: "Did not specify",
};

const CC1_LABELS: Record<string, string> = {
  "1": "Knew about it and saw this office's CC",
  "2": "Knew about it but did not see this office's CC",
  "3": "Learned of it only upon seeing this office's CC",
  "4": "Did not know and did not see a CC",
  no_answer: "No answer",
};
const CC2_LABELS: Record<string, string> = {
  "1": "Easy to see",
  "2": "Somewhat easy to see",
  "3": "Difficult to see",
  "4": "Not visible at all",
  "5": "N/A",
  no_answer: "No answer",
};
const CC3_LABELS: Record<string, string> = {
  "1": "Helped very much",
  "2": "Somewhat helped",
  "3": "Did not help",
  "4": "N/A",
  no_answer: "No answer",
};

// Codes left out of the CC tables and the CC results card. CC1's code 4 is a
// real answer; CC2's N/A is 5 and CC3's N/A is 4.
const CC_EXCLUDED: Record<"cc1" | "cc2" | "cc3", string[]> = {
  cc1: ["no_answer"],
  cc2: ["5", "no_answer"],
  cc3: ["4", "no_answer"],
};

const SQD_LABELS: Record<string, string> = {
  sqd0: "Overall Satisfaction",
  sqd1: "Responsiveness",
  sqd2: "Reliability",
  sqd3: "Access and Facilities",
  sqd4: "Communication",
  sqd5: "Costs",
  sqd6: "Integrity",
  sqd7: "Assurance",
  sqd8: "Outcome",
};

const SQD_COLUMNS: { key: keyof SQDRow; label: string }[] = [
  { key: "strongly_agree", label: "STRONGLY AGREE" },
  { key: "agree", label: "AGREE" },
  { key: "neutral", label: "NEUTRAL" },
  { key: "disagree", label: "DISAGREE" },
  { key: "strongly_disagree", label: "STRONGLY DISAGREE" },
  { key: "not_applicable", label: "NOT APPLICABLE" },
];

/* ---------- Formatting helpers ---------- */

const fmtPct = (v: number | null) => (v === null ? "—" : `${v.toFixed(2)}%`);
const fmtPct2 = fmtPct; // alias kept so existing references still compile

const ratingTone = (v: number | null) => {
  if (v === null) return "text-slate-500 bg-slate-100 ring-slate-200";
  if (v >= 80) return "text-emerald-700 bg-emerald-50 ring-emerald-200";
  if (v >= 50) return "text-amber-700 bg-amber-50 ring-amber-200";
  return "text-red-700 bg-red-50 ring-red-200";
};

const titleCase = (s: string) =>
  s === "unspecified" ? "Did not specify" : s.charAt(0).toUpperCase() + s.slice(1);

// Current calendar year in Philippine time.
const getCurrentYear = () =>
  Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", year: "numeric" }).format(new Date())
  );

// Returns percentages in hundredths (4567 = 45.67%) that always sum to
// exactly 10000, or all 0 when there are no responses.
const distributeBp = (counts: number[]): number[] => {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => 0);

  const raw = counts.map((c) => (c / total) * 10000);
  const base = raw.map(Math.floor);
  let leftover = 10000 - base.reduce((a, b) => a + b, 0);

  raw
    .map((r, i) => ({ i, frac: r - base[i] }))
    .sort((a, b) => b.frac - a.frac)
    .forEach(({ i }) => {
      if (leftover-- > 0) base[i] += 1;
    });

  return base;
};

// Returns 2-decimal percentages that always sum to exactly 100.00%
// (or all "0.00%" when there are no responses).
const distributePct = (counts: number[]): string[] => {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total === 0) return counts.map(() => "0.00%");
  return distributeBp(counts).map((bp) => `${(bp / 100).toFixed(2)}%`);
};

// Eligible CC answers only, with each choice's share in hundredths of a percent.
const ccBreakdown = (rows: CCRow[], key: keyof typeof CC_EXCLUDED) => {
  const eligible = rows.filter((r) => !CC_EXCLUDED[key].includes(r.code));
  const total = eligible.reduce((s, r) => s + r.n, 0);
  const bps = distributeBp(eligible.map((r) => r.n));
  const bp: Record<string, number> = {};
  eligible.forEach((r, i) => {
    bp[r.code] = bps[i];
  });
  return { total, bp };
};

/* ---------- Interpretation legend ---------- */

type LegendTier = {
  min: number;
  range: string;
  rating: string;
  dot: string;
  text: string;
};

// Listed lowest -> highest so the segmented bar fills left to right.
const SQD0_LEGEND: LegendTier[] = [
  { min: 0,  range: "Below 60.0%",  rating: "Poor",              dot: "bg-red-500",     text: "text-red-600" },
  { min: 60, range: "60.0% – 79.9%", rating: "Fair",              dot: "bg-amber-500",   text: "text-amber-600" },
  { min: 80, range: "80.0% – 89.9%", rating: "Satisfactory",      dot: "bg-sky-500",     text: "text-sky-600" },
  { min: 90, range: "90.0% – 94.9%", rating: "Very Satisfactory", dot: "bg-emerald-500", text: "text-emerald-600" },
  { min: 95, range: "95.0% – 100%",  rating: "Outstanding",       dot: "bg-violet-500",  text: "text-violet-600" },
];

// Uses thresholds rather than the printed ranges, so a 2-decimal value like
// 79.95 lands in the lower tier instead of falling between 79.9 and 80.0.
const interpret = (v: number | null, legend: LegendTier[]): LegendTier | null => {
  if (v === null) return null;
  for (let i = legend.length - 1; i >= 0; i--) {
    if (v >= legend[i].min) return legend[i];
  }
  return legend[0];
};

export default function CSMSection() {
  const thisYear = getCurrentYear();

  const [offices, setOffices] = useState<Office[]>([]);
  const [officeId, setOfficeId] = useState<string>("");
  // The live view always covers the current calendar year (Jan 1 - Dec 31).
  const [dateFrom, setDateFrom] = useState<string>(`${thisYear}-01-01`);
  const [dateTo, setDateTo] = useState<string>(`${thisYear}-12-31`);
  const [stats, setStats] = useState<CSMStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Archives
  const [mode, setMode] = useState<"current" | "archive">("current");
  const [archiveYears, setArchiveYears] = useState<ArchiveYear[]>([]);
  const [archiveYear, setArchiveYear] = useState<number | null>(null);
  const [noArchive, setNoArchive] = useState(false);

  // Services table
  const [showUnavailed, setShowUnavailed] = useState(false);

  useEffect(() => {
    fetch("/api/offices")
      .then((r) => r.json())
      .then((res) => setOffices(res.data ?? []))
      .catch(() => setOffices([]));
  }, []);

  useEffect(() => {
    fetch("/api/csm-response/archives")
      .then((r) => r.json())
      .then((res) => {
        const years: ArchiveYear[] = res.data ?? [];
        setArchiveYears(years);
        if (years.length) setArchiveYear(years[0].year);
      })
      .catch(() => setArchiveYears([]));
  }, []);

  const fetchStats = useCallback(async () => {
    setLoading(true);
    setError(false);
    setNoArchive(false);

    try {
      if (mode === "archive") {
        if (archiveYear === null) {
          setStats(null);
          return;
        }
        const params = new URLSearchParams();
        if (officeId) params.set("office_id", officeId);
        const res = await fetch(`/api/csm-response/archives/${archiveYear}?${params.toString()}`);
        if (res.status === 404) {
          setStats(null);
          setNoArchive(true);
          return;
        }
        const json = await res.json();
        setStats(json.data ?? null);
        return;
      }

      const params = new URLSearchParams();
      if (officeId) params.set("office_id", officeId);
      if (dateFrom) params.set("date_from", dateFrom);
      if (dateTo) params.set("date_to", dateTo);
      const res = await fetch(`/api/csm-response/stats?${params.toString()}`);
      const json = await res.json();
      setStats(json.data ?? null);
    } catch {
      setStats(null);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, [mode, archiveYear, officeId, dateFrom, dateTo]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Export works for a single office or for all offices (no office_id sent),
  // for both the live year and archived years.
  const exportCsv = useCallback(async () => {
    if (exporting || (mode === "archive" && noArchive)) return;
    setExporting(true);
    try {
      const params = new URLSearchParams();
      if (officeId) params.set("office_id", officeId);

      let url = "/api/csm-response/export";
      if (mode === "archive") {
        if (archiveYear === null) return;
        url = `/api/csm-response/archives/${archiveYear}/export`;
      } else {
        if (dateFrom) params.set("date_from", dateFrom);
        if (dateTo) params.set("date_to", dateTo);
      }

      const res = await fetch(`${url}?${params.toString()}`);
      if (!res.ok) throw new Error("CSV export failed");
      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition");
      const match = disposition?.match(/filename="([^"]+)"/);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = match?.[1] ?? "CSM_Tally_Sheet.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(link.href);
    } catch {
      setError(true);
    } finally {
      setExporting(false);
    }
  }, [officeId, dateFrom, dateTo, exporting, mode, archiveYear, noArchive]);

  const hasFilters = Boolean(officeId);
  const resetFilters = () => {
    setOfficeId("");
    setDateFrom(`${thisYear}-01-01`);
    setDateTo(`${thisYear}-12-31`);
  };

  const exportDisabled =
    mode === "archive" && (loading || noArchive || archiveYear === null);

  const exportDisabledReason =
    mode !== "archive" ? undefined
    : archiveYear === null ? "No archives yet"
    : noArchive ? "No archived data for this office"
    : undefined;

  const archivedAt = archiveYears.find((y) => y.year === archiveYear)?.archived_at;

  /* SQD1-8 table computations */
  const sqd18Rows = (stats?.sqd ?? []).filter((r) => r.dim !== "sqd0");
  const sqd18Sum = (key: (typeof SQD_COLUMNS)[number]["key"] | "total") =>
    sqd18Rows.reduce((s, r) => s + (Number(r[key]) || 0), 0);

  /* Services table computations */
  const services = stats?.services ?? [];
  const svcTotal = services.reduce((s, r) => s + Number(r.total_responses ?? 0), 0);
  const svcPcts = distributePct(services.map((r) => Number(r.total_responses ?? 0)));

  /* Unavailed services: listed for an office, but no responses in this scope */
  const unavailed = useMemo(() => {
    if (mode === "archive" || loading || !stats) return [];
    const norm = (s: string) => s.trim().toLowerCase();
    const availed = new Set((stats.services ?? []).map((r) => norm(r.service)));
    const scope = officeId ? offices.filter((o) => o.id === officeId) : offices;

    return scope
      .flatMap((o) =>
        (o.services ?? [])
          .filter((s) => s && !availed.has(norm(s)))
          .map((s) => ({ service: s, office: o.name }))
      )
      .sort((a, b) => a.office.localeCompare(b.office) || a.service.localeCompare(b.service));
  }, [mode, loading, stats, offices, officeId]);

  /* CC results card: eligible answers only; N/A and no-answer are excluded */
  const cc1 = ccBreakdown(stats?.cc1 ?? [], "cc1");
  const cc2 = ccBreakdown(stats?.cc2 ?? [], "cc2");
  const cc3 = ccBreakdown(stats?.cc3 ?? [], "cc3");
  const bpPct = (bp: number) => fmtPct(bp / 100);
  const awareBp = (cc1.bp["1"] ?? 0) + (cc1.bp["2"] ?? 0) + (cc1.bp["3"] ?? 0);

  const ccItems: CCItem[] = [
    {
      label: "Awareness",
      value: cc1.total === 0 ? null : bpPct(awareBp),
      tooltipTitle: "How this is computed",
      lines: [
        { label: CC1_LABELS["1"], value: bpPct(cc1.bp["1"] ?? 0) },
        { label: CC1_LABELS["2"], value: bpPct(cc1.bp["2"] ?? 0) },
        { label: CC1_LABELS["3"], value: bpPct(cc1.bp["3"] ?? 0) },
      ],
      sum: { label: "Sum", value: bpPct(awareBp) },
    },
    {
      label: "Visibility",
      value: cc2.total === 0 ? null : bpPct(cc2.bp["1"] ?? 0),
      tooltipTitle: "How this is computed",
      lines: [{ label: CC2_LABELS["1"], value: bpPct(cc2.bp["1"] ?? 0) }],
    },
    {
      label: "Helpfulness",
      value: cc3.total === 0 ? null : bpPct(cc3.bp["1"] ?? 0),
      tooltipTitle: "How this is computed",
      lines: [{ label: CC3_LABELS["1"], value: bpPct(cc3.bp["1"] ?? 0) }],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + filters */}
      <div className="flex flex-col gap-4 pt-6 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
            Client Satisfaction Measurement
          </h2>
          <p className="mt-1 text-sm text-slate-500">CSM Response Data Analytics</p>

          <div className="mt-3 inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-sm">
            <button
              type="button"
              onClick={() => setMode("current")}
              className={`rounded-md px-3 py-1 font-medium ${
                mode === "current" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              {thisYear}
            </button>
            <button
              type="button"
              disabled={archiveYears.length === 0}
              title={archiveYears.length === 0 ? "No archives yet" : undefined}
              onClick={() => setMode("archive")}
              className={`rounded-md px-3 py-1 font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                mode === "archive" ? "bg-emerald-600 text-white" : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              Archives
            </button>
          </div>
        </div>

        <FilterBar
          offices={offices}
          officeId={officeId}
          setOfficeId={setOfficeId}
          dateFrom={dateFrom}
          setDateFrom={setDateFrom}
          dateTo={dateTo}
          setDateTo={setDateTo}
          hasFilters={hasFilters}
          onReset={resetFilters}
          onExport={exportCsv}
          exporting={exporting}
          mode={mode}
          thisYear={thisYear}
          archiveYears={archiveYears}
          archiveYear={archiveYear}
          setArchiveYear={setArchiveYear}
          exportDisabled={exportDisabled}
          exportDisabledReason={exportDisabledReason}
        />
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Couldn't load CSM data. Check your connection and try again.
        </div>
      )}

      {mode === "archive" && archiveYear !== null && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          Read-only snapshot of {archiveYear}
          {archivedAt ? `, archived ${new Date(archivedAt).toLocaleDateString()}` : ""}.
        </div>
      )}

      {noArchive && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          No archived data for this office in {archiveYear}.
        </div>
      )}

      {/* Stat cards */}
<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <StatCard
          index={0}
          icon={ClipboardCheck}
          tone="emerald"
          label="Total responses"
          value={loading ? null : (stats?.total_responses ?? 0).toLocaleString()}
        />

        {/* Temporarily hidden. Re-add ThumbsUp to the lucide-react import to restore.
        <StatCard
          index={1}
          icon={ThumbsUp}
          tone="amber"
          label="Overall Satisfaction (SQD0)"
          value={loading ? null : fmtPct(stats?.overall_satisfaction_pct ?? null)}
          legend={SQD0_LEGEND}
          interpretation={loading ? null : interpret(stats?.overall_satisfaction_pct ?? null, SQD0_LEGEND)}
        /> */}

        <CCStatCard index={1} items={ccItems} loading={loading} />

        <StatCard
          index={2}
          icon={ClipboardCheck}
          tone="sky"
          label="Total overall score (SQD1-8)"
          value={loading ? null : fmtPct(stats?.sqd1_8_overall_score ?? null)}
          legend={SQD0_LEGEND}
          interpretation={loading ? null : interpret(stats?.sqd1_8_overall_score ?? null, SQD0_LEGEND)}
        />
      </div>

      {/* Demographic profile */}
      <Card title="Demographic Profile" icon={Users2}>
        <div className="flex flex-col divide-y divide-slate-100">
          <DemoTable
            label="Age"
            rows={(stats?.age ?? []).map((r) => [AGE_LABELS[r.bucket] ?? r.bucket, r.external, r.internal, r.total])}
            loading={loading}
          />
          <DemoTable
            label="Sex"
            rows={(stats?.sex ?? []).map((r) => [titleCase(r.sex), r.external, r.internal, r.total])}
            loading={loading}
          />
          <DemoTable
            label="Customer type"
            rows={(stats?.customer_type ?? []).map((r) => [titleCase(r.client_type), r.external, r.internal, r.total])}
            loading={loading}
          />
        </div>
      </Card>

      {/* Citizen's Charter awareness */}
      <Card title="Citizen's Charter" icon={Eye}>
        <div className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-3 md:divide-x md:divide-y-0">
          <CCTable heading="CC1. Awareness" rows={stats?.cc1 ?? []} labels={CC1_LABELS} loading={loading} excluded={CC_EXCLUDED.cc1} />
          <CCTable heading="CC2. Visibility" rows={stats?.cc2 ?? []} labels={CC2_LABELS} loading={loading} excluded={CC_EXCLUDED.cc2} />
          <CCTable heading="CC3. Helpfulness" rows={stats?.cc3 ?? []} labels={CC3_LABELS} loading={loading} excluded={CC_EXCLUDED.cc3} />
        </div>
      </Card>

      {/* Overall Satisfaction (SQD0) */}
      <Card title="Service Quality Dimension 0" icon={ClipboardCheck}>
        <div className="-mx-6 overflow-x-auto px-6">
          <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pr-6 text-left text-xs font-semibold text-slate-500">
                  DIMENSION
                </th>
                {SQD_COLUMNS.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500"
                  >
                    {c.label}
                  </th>
                ))}
                <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">
                  TOTAL
                </th>
                <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pl-3 text-right text-xs font-semibold text-slate-500">
                  OVERALL (%)
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonRows cols={9} rows={1} />
              ) : !stats?.sqd?.find((r) => r.dim === "sqd0") ? (
                <EmptyRow cols={9} label="No data yet" />
              ) : (
                (() => {
                  const r = stats.sqd.find((row) => row.dim === "sqd0")!;
                  return (
                    <tr className="bg-slate-50/70">
                      <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">
                        {SQD_LABELS[r.dim] ?? r.dim}
                      </td>
                      {SQD_COLUMNS.map((c) => (
                        <td key={c.key} className="border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600">
                          {r[c.key] as number}
                        </td>
                      ))}
                      <td className="border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700">
                        {r.total}
                      </td>
                      <td className="border-b border-slate-100 py-3 pl-3 text-right">
                        <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating)}`}>
                          {fmtPct(r.overall_rating)}
                        </span>
                      </td>
                    </tr>
                  );
                })()
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* SQD1-8 */}
      <Card title="Service Quality Dimensions 1-8" icon={ClipboardCheck}>
        <div className="-mx-6 overflow-x-auto px-6">
          <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pr-6 text-left text-xs font-semibold text-slate-500">
                  DIMENSION
                </th>
                {SQD_COLUMNS.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500"
                  >
                    {c.label}
                  </th>
                ))}
                <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white px-3 py-2.5 text-right text-xs font-semibold text-slate-500">
                  TOTAL
                </th>
                <th scope="col" className="sticky top-0 whitespace-nowrap border-b border-slate-200 bg-white py-2.5 pl-3 text-right text-xs font-semibold text-slate-500">
                  OVERALL (%)
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonRows cols={9} rows={4} />
              ) : sqd18Rows.length === 0 ? (
                <EmptyRow cols={9} label="No SQD data yet" />
              ) : (
                sqd18Rows.map((r) => (
                  <tr key={r.dim} className="group hover:bg-slate-50">
                    <td className="border-b border-slate-100 py-3 pr-6 font-medium text-slate-900">
                      {SQD_LABELS[r.dim] ?? r.dim}
                    </td>
                    {SQD_COLUMNS.map((c) => (
                      <td key={c.key} className="border-b border-slate-100 px-3 py-3 text-right tabular-nums text-slate-600">
                        {r[c.key] as number}
                      </td>
                    ))}
                    <td className="border-b border-slate-100 px-3 py-3 text-right font-medium tabular-nums text-slate-700">
                      {r.total}
                    </td>
                    <td className="border-b border-slate-100 py-3 pl-3 text-right">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating)}`}>
                        {fmtPct(r.overall_rating)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <td className="border-t-2 border-slate-300 py-3 pr-6 font-semibold text-slate-900">
                  TOTAL OVERALL SCORE
                </td>
                {SQD_COLUMNS.map((c) => (
                  <td key={c.key} className="border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                    {loading ? null : sqd18Sum(c.key)}
                  </td>
                ))}
                <td className="border-t-2 border-slate-300 px-3 py-3 text-right font-semibold tabular-nums text-slate-900">
                  {loading ? null : sqd18Sum("total")}
                </td>
                <td className="border-t-2 border-slate-300 py-3 pl-3 text-right">
                  {loading ? null : (
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(stats?.sqd1_8_overall_score ?? null)}`}>
                      {fmtPct2(stats?.sqd1_8_overall_score ?? null)}
                    </span>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* Services table */}
      <Card
        title="Services Availed"
        icon={ClipboardCheck}
        action={
          mode === "current" && (
            <button
              type="button"
              onClick={() => setShowUnavailed((v) => !v)}
              disabled={loading}
              aria-expanded={showUnavailed}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            >
              {showUnavailed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showUnavailed ? "Hide unavailed services" : "Show unavailed services"}
              {!loading && (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-slate-600">
                  {unavailed.length}
                </span>
              )}
            </button>
          )
        }
      >
        <div className="-mx-6 overflow-x-auto px-6">
          <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
            <colgroup>
              <col />
              <col className="w-32" />
              <col className="w-32" />
              <col className="w-32" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col" className="border-b border-slate-200 py-2.5 pr-4 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Service</th>
                <th scope="col" className="border-b border-slate-200 px-2 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">No. of Times Availed</th>
                <th scope="col" className="border-b border-slate-200 px-2 py-2.5 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Overall (%)</th>
                <th scope="col" className="border-b border-slate-200 py-2.5 pl-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Overall Rating</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <SkeletonRows cols={4} rows={4} />
              ) : services.length === 0 ? (
                <EmptyRow cols={4} label="No service data yet" />
              ) : (
                services.map((r, i) => (
                  <tr key={r.service} className="hover:bg-slate-50">
                    <td className="border-b border-slate-100 py-2.5 pr-4 text-slate-900">{r.service}</td>
                    <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums text-slate-600">{r.total_responses}</td>
                    <td className="border-b border-slate-100 px-2 py-2.5 text-right tabular-nums text-slate-500">{svcPcts[i]}</td>
                    <td className="border-b border-slate-100 py-2.5 pl-2 text-right">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(r.overall_rating ?? 0)}`}>
                        {fmtPct(r.overall_rating ?? 0)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <td className="border-t-2 border-slate-300 py-2.5 pr-4 font-semibold text-slate-900">TOTAL</td>
                <td className="border-t-2 border-slate-300 px-2 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                  {loading ? null : svcTotal}
                </td>
                <td className="border-t-2 border-slate-300 px-2 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                  {loading ? null : svcTotal === 0 ? "0.00%" : "100.00%"}
                </td>
                <td className="border-t-2 border-slate-300 py-2.5 pl-2 text-right">
                  {loading ? null : (
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ring-1 ring-inset ${ratingTone(stats?.overall_satisfaction_pct ?? 0)}`}>
                      {fmtPct(stats?.overall_satisfaction_pct ?? 0)}
                    </span>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {showUnavailed && mode === "current" && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4"
          >
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Unavailed services ({unavailed.length})
            </p>
            {unavailed.length === 0 ? (
              <p className="text-sm text-slate-400">Every listed service has at least one response.</p>
            ) : (
              <ul className="divide-y divide-slate-200/70">
                {unavailed.map((u, i) => (
                  <li key={`${u.office}-${u.service}-${i}`} className="flex items-baseline justify-between gap-4 py-2 text-sm">
                    <span className="text-slate-700">{u.service}</span>
                    {!officeId && <span className="shrink-0 text-xs text-slate-400">{u.office}</span>}
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </Card>
    </div>
  );
}

/* ---------- Filter bar ---------- */

function FilterBar({
  offices, officeId, setOfficeId, dateFrom, setDateFrom, dateTo, setDateTo, onExport, exporting,
  mode, thisYear, archiveYears, archiveYear, setArchiveYear, exportDisabled, exportDisabledReason,
}: {
  offices: Office[];
  officeId: string;
  setOfficeId: (v: string) => void;
  dateFrom: string;
  setDateFrom: (v: string) => void;
  dateTo: string;
  setDateTo: (v: string) => void;
  hasFilters: boolean;
  onReset: () => void;
  onExport: () => void;
  exporting: boolean;
  mode: "current" | "archive";
  thisYear: number;
  archiveYears: ArchiveYear[];
  archiveYear: number | null;
  setArchiveYear: (v: number) => void;
  exportDisabled: boolean;
  exportDisabledReason?: string;
}) {
  const officeLabelId = useId();
  const fromLabelId = useId();
  const toLabelId = useId();

  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex flex-col gap-1">
        <label id={officeLabelId} className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
          Office
        </label>
        <OfficeCombobox
          labelId={officeLabelId}
          offices={offices}
          officeId={officeId}
          setOfficeId={setOfficeId}
        />
      </div>

      {mode === "archive" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor="csm-archive-year" className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Archived year
          </label>
          <select
            id="csm-archive-year"
            value={archiveYear ?? ""}
            onChange={(e) => setArchiveYear(Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
          >
            {archiveYears.map((y) => (
              <option key={y.year} value={y.year}>
                {y.year}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1">
            <label id={fromLabelId} htmlFor="csm-date-from" className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              From
            </label>
            <input
              id="csm-date-from"
              aria-labelledby={fromLabelId}
              type="date"
              value={dateFrom}
              min={`${thisYear}-01-01`}
              max={`${thisYear}-12-31`}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label id={toLabelId} htmlFor="csm-date-to" className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              To
            </label>
            <input
              id="csm-date-to"
              aria-labelledby={toLabelId}
              type="date"
              value={dateTo}
              min={`${thisYear}-01-01`}
              max={`${thisYear}-12-31`}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
          </div>
        </>
      )}

      <button
        type="button"
        onClick={onExport}
        disabled={exporting || exportDisabled}
        title={exportDisabledReason}
        className="mt-5 flex items-center gap-1.5 self-center rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
      >
        <Download className="h-3.5 w-3.5" />
        {exporting ? "Generating…" : "Export CSV"}
      </button>
    </div>
  );
}

/* ---------- Office autocomplete combobox ---------- */

function highlightMatch(name: string, query: string) {
  if (!query) return name;
  const idx = name.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return name;
  return (
    <>
      {name.slice(0, idx)}
      <mark className="rounded-sm bg-emerald-100 text-emerald-900">
        {name.slice(idx, idx + query.length)}
      </mark>
      {name.slice(idx + query.length)}
    </>
  );
}

function OfficeCombobox({
  labelId, offices, officeId, setOfficeId,
}: {
  labelId: string;
  offices: Office[];
  officeId: string;
  setOfficeId: (v: string) => void;
}) {
  const inputId = useId();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOffice = useMemo(
    () => offices.find((o) => o.id === officeId) ?? null,
    [offices, officeId]
  );

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Keep the visible text in sync with the selected office whenever it
  // changes externally (e.g. reset filters) and the dropdown isn't open.
  useEffect(() => {
    if (!open) setQuery(selectedOffice?.name ?? "");
  }, [selectedOffice, open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return offices;
    // Predictive ranking: names starting with the query surface before names
    // that merely contain it elsewhere.
    return [...offices]
      .filter((o) => o.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      });
  }, [offices, query]);

  // options[0] is always the synthetic "All offices" entry.
  const optionCount = results.length + 1;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery(selectedOffice?.name ?? "");
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open, selectedOffice]);

  const choose = (id: string, name: string) => {
    setOfficeId(id);
    setQuery(name);
    setOpen(false);
    setActiveIndex(-1);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      setOpen(true);
      setActiveIndex(0);
      e.preventDefault();
      return;
    }
    if (!open) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % optionCount);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? optionCount - 1 : i - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex === 0) {
        choose("", "");
      } else if (activeIndex > 0) {
        const office = results[activeIndex - 1];
        if (office) choose(office.id, office.name);
      } else if (results.length > 0) {
        // No option highlighted yet (user just typed and hit Enter) — pick
        // the closest match, i.e. the top-ranked result.
        choose(results[0].id, results[0].name);
      } else if (query.trim() === "") {
        choose("", "");
      }
    } else if (e.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
      setQuery(selectedOffice?.name ?? "");
    }
  };

  return (
    <div ref={containerRef} className="relative w-80">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
        <input
          ref={inputRef}
          id={inputId}
          aria-labelledby={labelId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          type="text"
          placeholder="All offices"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={handleKeyDown}
          className="w-full cursor-text rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-7 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
        />
        {(query || officeId) && (
          <button
            type="button"
            tabIndex={-1}
            onClick={() => choose("", "")}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Clear office selection"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg"
        >
          <li
            role="option"
            aria-selected={officeId === ""}
            onMouseDown={(e) => { e.preventDefault(); choose("", ""); }}
            onMouseEnter={() => setActiveIndex(0)}
            className={`flex cursor-pointer items-center justify-between px-3 py-1.5 ${
              activeIndex === 0 ? "bg-emerald-50 text-emerald-700" : "text-slate-700 hover:bg-slate-50"
            }`}
          >
            All offices
            {officeId === "" && <Check className="h-3.5 w-3.5 text-emerald-600" />}
          </li>

          {results.length === 0 ? (
            <li className="px-3 py-2 text-slate-400">No offices match &ldquo;{query}&rdquo;</li>
          ) : (
            results.map((o, i) => {
              const idx = i + 1;
              return (
                <li
                  key={o.id}
                  role="option"
                  aria-selected={officeId === o.id}
                  onMouseDown={(e) => { e.preventDefault(); choose(o.id, o.name); }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 ${
                    activeIndex === idx ? "bg-emerald-50 text-emerald-700" : "text-slate-700 hover:bg-slate-50"
                  }`}
                >
                  <span className="truncate">{highlightMatch(o.name, query)}</span>
                  {officeId === o.id && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}

/* ---------- Stat card ---------- */

const STAT_TONES: Record<string, string> = {
  emerald: "bg-emerald-50 text-emerald-600",
  sky: "bg-sky-50 text-sky-600",
  amber: "bg-amber-50 text-amber-600",
  violet: "bg-violet-50 text-violet-600",
};

function StatCard({
  index, icon: Icon, tone, label, value, legend, interpretation,
}: {
  index: number;
  icon: React.ElementType;
  tone: keyof typeof STAT_TONES;
  label: string;
  value: string | null;
  legend?: LegendTier[];
  interpretation?: LegendTier | null;
}) {
  const showLegend = Boolean(legend);

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      tabIndex={showLegend ? 0 : undefined}
      className={`group relative rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ${
        showLegend
          ? "cursor-help transition-shadow hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
          : ""
      }`}
    >
      <div className={`mb-3 inline-flex h-9 w-9 items-center justify-center rounded-xl ${STAT_TONES[tone]}`}>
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
    </motion.div>
  );
}

/* ---------- CC results stat card ---------- */

type CCItem = {
  label: string;
  value: string | null;
  tooltipTitle: string;
  lines: { label: string; value: string }[];
  sum?: { label: string; value: string };
};

// One card, three rows. Each row's tooltip is absolutely positioned, so it
// overlaps the rows below it and never changes the card's height.
function CCStatCard({ index, items, loading }: { index: number; items: CCItem[]; loading: boolean }) {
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

/* ---------- Card shell ---------- */

function Card({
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

function DemoTable({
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

function CCTable({
  heading, rows, labels, loading, excluded,
}: {
  heading: string;
  rows: { code: string; n: number }[];
  labels: Record<string, string>;
  loading: boolean;
  excluded: string[];
}) {
  // N/A and no-answer rows are left out of the list, the total and the percentages.
  const eligible = rows.filter((r) => !excluded.includes(r.code));
  const hidden = rows
    .filter((r) => excluded.includes(r.code))
    .reduce((sum, r) => sum + r.n, 0);
  const total = eligible.reduce((sum, r) => sum + r.n, 0);
  const pcts = distributePct(eligible.map((r) => r.n));

  return (
    <div className="px-0 py-4 first:pl-0 last:pr-0 md:px-5 md:py-0">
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
          <div className="flex items-baseline justify-between border-t border-slate-200 pt-2.5">
            <span className="text-xs font-semibold text-slate-900">TOTAL</span>
            <span className="text-xs font-semibold tabular-nums text-slate-900">
              {total} <span className="font-normal text-slate-500">({total === 0 ? "0.00%" : "100.00%"})</span>
            </span>
          </div>
          {hidden > 0 && (
            <p className="text-[11px] text-slate-400">{hidden} N/A or unanswered excluded</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Shared table states ---------- */

function SkeletonRows({ cols, rows }: { cols: number; rows: number }) {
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

function EmptyRow({ cols, label }: { cols: number; label: string }) {
  return (
    <tr>
      <td colSpan={cols} className="py-10 text-center text-sm text-slate-400">
        {label}
      </td>
    </tr>
  );
}
