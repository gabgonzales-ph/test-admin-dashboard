import { useContext, useId, useRef, useState } from "react";
import { ChevronDown, Mail, MailOpen, Mailbox } from "lucide-react";
import { useSuggestionGroups, useSuggestionList, type SuggestionItem } from "../useinsights";
import { ScopeContext } from "./ScopeContext";
import { CommentMetaCard, useSideCard } from "./SideCard";

export const SQD_FALLBACK: Record<string, string> = {
  sqd1: "Responsiveness", sqd2: "Reliability", sqd3: "Access and Facilities",
  sqd4: "Communication", sqd5: "Costs", sqd6: "Integrity", sqd7: "Assurance", sqd8: "Outcome",
  other: "Other topics",
};
// Decorative stagger for the index-card tabs. Repeats by position, so it does not follow the data
// and implies no volume. Offsets are smaller on narrow screens so labels never clip.
const TAB_OFFSET = ["ml-0", "ml-3 sm:ml-6", "ml-6 sm:ml-12", "ml-3 sm:ml-6"];
// SuggestionItem already has control_no. Add `service` and `office_name` to it, and to the
// /api/csm-response/insights/suggestions response, then drop this extension.
type SuggestionWithMeta = SuggestionItem & { service?: string | null; office_name?: string | null };

// Height animation without measuring: grid rows 0fr -> 1fr
function Reveal({ open, id, children }: { open: boolean; id: string; children: React.ReactNode }) {
  return (
    <div
      id={id}
      className={`grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
      }`}
    >
      <div className={`min-h-0 overflow-hidden transition-opacity duration-200 motion-reduce:transition-none ${open ? "opacity-100 delay-75" : "opacity-0"}`}>
        {children}
      </div>
    </div>
  );
}

// Original client comments that propose a change, grouped by SQD. Live, never cached,
// never sent to Gemini, and with no effect on any score or priority.
export function SuggestionBox({ labelFor }: { labelFor: (id: string) => string }) {
  const scope = useContext(ScopeContext);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null); // one group at a time
  const { groups, loading, loaded, error, load } = useSuggestionGroups(scope);

  const toggleBox = () => {
    const next = !open;
    setOpen(next);
    if (next && !loaded) load();
    if (!next) setOpenGroup(null);
  };

  return (
    <div>
      <div className="overflow-hidden rounded-xl border border-neutral-900 bg-white shadow-sm">
        <button
          type="button"
          onClick={toggleBox}
          aria-expanded={open}
          aria-controls={panelId}
          className="flex w-full items-center gap-3 bg-neutral-900 px-4 py-3.5 text-left text-white transition-colors hover:bg-neutral-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/70 motion-reduce:transition-none"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/15">
            <Mailbox className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 text-[15px] font-medium leading-5">Clients&apos; Suggestion Box</span>
          <ChevronDown
            className={`ml-auto h-[18px] w-[18px] shrink-0 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>

        <Reveal open={open} id={panelId}>
          <div>
            {loading && !loaded && <p role="status" className="px-4 py-3 text-xs text-slate-500">Loading suggestions…</p>}
            {error && (
              <p role="alert" className="px-4 py-3 text-xs text-red-700">
                {error}{" "}
                <button type="button" onClick={load} className="font-medium underline">Try again</button>
              </p>
            )}
            {loaded && groups.length === 0 && (
              <p className="px-4 py-3 text-[13px] text-slate-500">No client suggestions yet for this selection.</p>
            )}

            {groups.length > 0 && (
              <ul>
                {groups.map((g) => (
                  <GroupRow
                    key={g}
                    group={g}
                    label={labelFor(g)}
                    open={openGroup === g}
                    onToggle={() => setOpenGroup((cur) => (cur === g ? null : g))}
                  />
                ))}
              </ul>
            )}
          </div>
        </Reveal>
      </div>

      <p className="mt-3 px-1 text-xs leading-[18px] text-slate-500">
        Not counted. No effect on any score or priority.
      </p>
    </div>
  );
}function GroupRow({
  group, label, open, onToggle,
}: { group: string; label: string; open: boolean; onToggle: () => void }) {
  const scope = useContext(ScopeContext);
  const panelId = useId();
  const { items, hasMore, loading, loaded, error, load } = useSuggestionList({ group, ...scope });

  const toggle = () => {
    if (!open && !loaded) load(false); // fetch on first open only; reopening reuses the list
    onToggle();
  };

  const Icon = open ? MailOpen : Mail;

  return (
    <li className="border-t border-neutral-200">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className={`flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-neutral-500/40 motion-reduce:transition-none ${
          open ? "bg-neutral-100 text-neutral-900" : "bg-white text-slate-900 hover:bg-neutral-50"
        }`}
      >
        <Icon className={`h-4 w-4 shrink-0 ${open ? "text-neutral-900" : "text-slate-400"}`} aria-hidden="true" />
        <span className={`rounded-md border px-1.5 text-[11px] leading-[18px] ${open ? "border-neutral-400 bg-white text-neutral-800" : "border-slate-300 text-slate-500"}`}>
          {group === "other" ? "Other" : group.toUpperCase()}
        </span>
        <span className="font-medium">{label}</span>
        <ChevronDown
          className={`ml-auto h-[18px] w-[18px] shrink-0 text-slate-500 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      <Reveal open={open} id={panelId}>
        <div className="bg-neutral-100 px-4 pb-4 pt-1">
          {loading && !loaded && <p role="status" className="text-xs text-slate-500">Loading comments…</p>}
          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}{" "}
              <button type="button" onClick={() => load(items.length > 0)} className="font-medium underline">Try again</button>
            </p>
          )}
          {loaded && items.length === 0 && <p className="text-xs text-slate-500">No comments to show.</p>}

          <ul className="space-y-2">
            {items.map((it) => (
              <SuggestionRow key={it.id} item={it} group={group} />
            ))}
          </ul>

          {hasMore && (
            <button
              type="button"
              onClick={() => load(true)}
              disabled={loading}
              className="mt-2.5 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-[11px] font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-500/30"
            >
              {loading ? "Loading…" : "Load more"}
            </button>
          )}
        </div>
      </Reveal>
    </li>
  );
}
// A comment appears under every group it has a theme in, so the id includes the group.
function SuggestionRow({ item, group }: { item: SuggestionItem; group: string }) {
  const side = useSideCard();
  const ref = useRef<HTMLLIElement>(null);
  const meta = item as SuggestionWithMeta;
  const cardId = `comment:${group}:${item.id}`;

  const show = () => {
    if (ref.current) {
      side.show(
        cardId,
        ref.current,
        <CommentMetaCard controlNumber={meta.control_no} service={meta.service} office={meta.office_name} />,
      );
    }
  };

  return (
    <li
      ref={ref}
      tabIndex={0}
      onMouseEnter={show}
      onMouseLeave={() => side.hide(cardId)}
      onFocus={show}
      onBlur={() => side.hide(cardId)}
className="rounded-lg border border-neutral-200 bg-white px-3 py-2.5 outline-none transition-colors hover:border-neutral-400 focus-visible:border-neutral-600 focus-visible:ring-2 focus-visible:ring-neutral-500/30 motion-reduce:transition-none"    >
      <p className="whitespace-pre-wrap text-[13px] italic leading-5 text-slate-800">&ldquo;{item.text}&rdquo;</p>
      {/* Read by screen readers, and shown inline on touch screens where there is no hover */}
      <p className="sr-only text-[11px] text-slate-500 [@media(hover:none)]:not-sr-only [@media(hover:none)]:mt-1.5">
        Control number {meta.control_no || "not recorded"} · {meta.office_name || "office not recorded"} · {meta.service || "service not recorded"}
      </p>
    </li>
  );
}