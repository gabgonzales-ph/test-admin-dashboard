import { useContext, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import type { CommentSignal } from "@/backend/utils/csm/csmCommentCounts";
import { useCommentMentions, type MentionItem } from "../useinsights";
import { ScopeContext } from "./ScopeContext";
import { CommentMetaCard, useSideCard } from "./SideCard";

const PREVIEW = 3; // comments shown before "Show more"

// MentionItem already has control_no. The service availed isn't returned yet: add `service`
// to MentionItem and to the /api/csm-response/insights/comments response, then drop this extension.
type MentionWithMeta = MentionItem & { service?: string | null; office_name?: string | null };

// Button that reveals the comments behind an item's mentions.
// Comment text is fetched live on first open and is never part of the cached result.
export function CommentMentions({ findingId, signal }: { findingId: string; signal: CommentSignal }) {
  const scope = useContext(ScopeContext);
  const panelId = useId();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { items, hasMore, loading, loaded, error, load } = useCommentMentions({ findingId, ...scope });

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && !loaded) load(false); // first open only; reopening reuses the list
  };

  const collapsed = !expanded && items.length > PREVIEW;
  const visible = collapsed ? items.slice(0, PREVIEW) : items;
  const showMoreButton = collapsed || hasMore;

  const onMore = () => {
    if (collapsed) { setExpanded(true); return; }
    setExpanded(true);
    load(true);
  };

  return (
    <div className="mt-3 border-t border-slate-200/70 pt-2.5">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        {open ? "Hide" : "Show"} {signal.relatedOnly ? "related comments" : "comment mentions"}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="panel"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="-mx-1 overflow-hidden px-1"
          >
            <div className="pt-2.5">
              {loading && !loaded && (
                <p className="text-xs text-slate-500" role="status">Loading comments…</p>
              )}
              {error && (
                <p role="alert" className="text-xs text-red-700">
                  {error}{" "}
                  <button type="button" onClick={() => load(items.length > 0)} className="font-medium underline">
                    Try again
                  </button>
                </p>
              )}
              {loaded && items.length === 0 && <p className="text-xs text-slate-500">No comments to show.</p>}

              {visible.length > 0 && (
                <ul className="-mx-2 space-y-0.5">
                  {visible.map((it) => (
                    <MentionRow key={it.id} item={it} />
                  ))}
                </ul>
              )}

              {showMoreButton && (
                <button
                  type="button"
                  onClick={onMore}
                  disabled={loading}
                  className="mt-1.5 text-xs font-medium text-emerald-700 hover:underline disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30"
                >
                  {loading ? "Loading…" : collapsed ? `Show ${items.length - PREVIEW} more` : "Load more"}
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MentionRow({ item }: { item: MentionItem }) {
  const side = useSideCard();
  const ref = useRef<HTMLLIElement>(null);
  const [full, setFull] = useState(false);
  const meta = item as MentionWithMeta;
  const cardId = `comment:${item.id}`;

  const show = () => {
    if (ref.current) {
      side.show(cardId, ref.current, <CommentMetaCard controlNumber={meta.control_no} service={meta.service} office={meta.office_name} />);
    }
  };

  return (
    <li
      ref={ref}
      data-comment-row
      onMouseEnter={show}
      onMouseLeave={() => side.hide(cardId)}
      onFocus={show}
      onBlur={() => side.hide(cardId)}
    >
      <button
        type="button"
        onClick={() => setFull((v) => !v)}
        aria-expanded={full}
        className="block w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500/30"
      >
        <span className={`block whitespace-pre-wrap text-[13px] italic leading-5 text-slate-700 ${full ? "" : "line-clamp-2"}`}>
          &ldquo;{item.text}&rdquo;
        </span>
      </button>
      {/* Read by screen readers, and shown inline on touch screens where there is no hover */}
      <p className="sr-only text-[11px] text-slate-500 [@media(hover:none)]:not-sr-only [@media(hover:none)]:px-2 [@media(hover:none)]:pb-1">
        Control number {meta.control_no || "not recorded"} · {meta.office_name || "office not recorded"} · {meta.service || "service not recorded"}
      </p>
    </li>
  );
}