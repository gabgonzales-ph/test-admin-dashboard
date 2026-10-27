"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Briefcase, Building2, FileText, Hash, Target, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

/*
  One shared "side card" slot that floats to the left of the Insights panel.
  Only one card shows at a time: hovering a comment replaces the focus-areas card,
  and moving back onto the suggestion brings it back.
*/

type Card = { id: string; node: ReactNode; top: number; right: number };
type Api = {
  show: (id: string, anchor: HTMLElement, node: ReactNode) => void;
  hide: (id: string) => void;
  hideAny: () => void;
};

const GAP = 14;          // space between the card and the panel edge
const OPEN_DELAY = 120;  // ms before the first card opens (avoids flicker when passing over)
const CLOSE_DELAY = 80;  // ms grace so moving between rows doesn't blink
const SWITCH_DELAY = 150; // ms before a comment card gives way to focus areas, so crossing a gap doesn't bounce

const SideCardContext = createContext<Api>({ show() {}, hide() {}, hideAny() {} });
export const useSideCard = () => useContext(SideCardContext);

export function SideCardProvider({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  const [card, setCard] = useState<Card | null>(null);
  const cardRef = useRef<Card | null>(null);
  const pendingId = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => setMounted(true), []);

  const commit = useCallback((next: Card | null) => {
    cardRef.current = next;
    setCard(next);
  }, []);

  const show = useCallback<Api["show"]>((id, anchor, node) => {
    if (cardRef.current?.id === id) { window.clearTimeout(timer.current); return; }
    if (pendingId.current === id) return;
    window.clearTimeout(timer.current);

    const run = () => {
      pendingId.current = null;
      const panel = anchor.closest<HTMLElement>('[role="dialog"]');
      const left = (panel ?? anchor).getBoundingClientRect().left;
      commit({ id, node, top: anchor.getBoundingClientRect().top, right: window.innerWidth - left + GAP });
    };

    const current = cardRef.current;
    if (!current) {
      pendingId.current = id;
      timer.current = window.setTimeout(run, OPEN_DELAY);
    } else if (id.startsWith("focus:") && current.id.startsWith("comment:")) {
      // Leaving a comment for the card: wait a beat, so a quick pass over a gap doesn't bounce
      pendingId.current = id;
      timer.current = window.setTimeout(run, SWITCH_DELAY);
    } else {
      run(); // already open: switch straight away
    }
  }, [commit]);

  const hide = useCallback<Api["hide"]>((id) => {
    window.clearTimeout(timer.current);
    pendingId.current = null;
    timer.current = window.setTimeout(() => {
      if (cardRef.current?.id === id) commit(null);
    }, CLOSE_DELAY);
  }, [commit]);

  // The pointer left the whole suggestion card, so close whichever card is showing.
  const hideAny = useCallback(() => {
    window.clearTimeout(timer.current);
    pendingId.current = null;
    timer.current = window.setTimeout(() => commit(null), CLOSE_DELAY);
  }, [commit]);

  // Positions are measured once, so close on scroll or resize instead of drifting.
  useEffect(() => {
    const close = () => { window.clearTimeout(timer.current); pendingId.current = null; commit(null); };
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
      window.clearTimeout(timer.current);
    };
  }, [commit]);

  const api = useMemo(() => ({ show, hide, hideAny }), [show, hide, hideAny]);

  return (
    <SideCardContext.Provider value={api}>
      {children}
      {mounted &&
        createPortal(
          <AnimatePresence>
            {card && (
              <motion.div
                key="side-card"
                aria-hidden="true"
                initial={{ opacity: 0, x: reduce ? 0 : 8, scale: reduce ? 1 : 0.97, y: card.top }}
                animate={{ opacity: 1, x: 0, scale: 1, y: card.top }}
                exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.1 } }}
                transition={{ duration: reduce ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                style={{ position: "fixed", top: 0, right: card.right, transformOrigin: "100% 28px" }}
                className="pointer-events-none z-50 w-64 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_12px_32px_-8px_rgba(15,23,42,0.18),0_2px_6px_rgba(15,23,42,0.06)]"
              >
                <span className="absolute -right-1.5 top-[22px] h-3 w-3 rotate-45 border-r border-t border-slate-200/80 bg-white" />
                {card.node}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </SideCardContext.Provider>
  );
}

/* ---------- Card contents ---------- */

function CardHeader({ icon: Icon, title, count }: { icon: LucideIcon; title: string; count?: number }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-emerald-50 text-emerald-700">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
      <p className="text-[13px] font-semibold leading-5 text-slate-900">{title}</p>
      {count != null && (
        <span className="ml-auto rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-slate-600">
          {count}
        </span>
      )}
    </div>
  );
}

export function FocusAreasCard({ areas }: { areas: string[] }) {
  return (
    <div>
      <CardHeader icon={Target} title="Focus areas" count={areas.length} />
      <ul className="mt-3 space-y-2.5">
        {areas.map((a) => (
          <li key={a} className="border-l-2 border-emerald-200 pl-2.5 text-[13px] leading-[18px] text-slate-700">
            {a}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Field({ icon: Icon, label, value, mono }: { icon: LucideIcon; label: string; value?: string | null; mono?: boolean }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500">
        <Icon className="h-3 w-3" aria-hidden="true" />
        {label}
      </dt>
      <dd className="mt-1.5">
        {value ? (
          mono ? (
            <span className="inline-block rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[12px] leading-4 tracking-tight text-slate-900">
              {value}
            </span>
          ) : (
            <span className="block text-[13px] font-medium leading-[18px] text-slate-900">{value}</span>
          )
        ) : (
          <span className="block text-[13px] italic leading-[18px] text-slate-400">Not recorded</span>
        )}
      </dd>
    </div>
  );
}

export function CommentMetaCard({
  controlNumber, service, office,
}: { controlNumber?: string | null; service?: string | null; office?: string | null }) {
  return (
    <div>
      <CardHeader icon={FileText} title="Comment Details" />
      <dl className="mt-3 space-y-3.5">
        <Field icon={Hash} label="Control No." value={controlNumber} mono />
        <Field icon={Building2} label="Office" value={office} />
        <Field icon={Briefcase} label="Service Availed" value={service} />
      </dl>
    </div>
  );
}