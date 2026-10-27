import { SQD0_LEGEND } from "../../shared";

export const GROUP_LABEL = "mb-2.5 text-xs font-semibold tracking-[0.02em] text-slate-500";
export const CARD = "rounded-xl border border-slate-200/70 bg-slate-50 p-4";

export const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", { timeZone: "Asia/Manila", dateStyle: "medium", timeStyle: "short" })
    .format(new Date(iso));

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="py-6 first:pt-0 last:pb-0">
      <h4 className="mb-3 text-[13px] font-semibold leading-5 text-slate-900">{title}</h4>
      {children}
    </section>
  );
}

export function TierBadge({ tier }: { tier: string | null }) {
  const t = SQD0_LEGEND.find((l) => l.rating === tier);
  if (!t) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${t.text}`}>
      <span className={`h-2 w-2 rounded-full ${t.dot}`} aria-hidden="true" />
      {t.rating}
    </span>
  );
}