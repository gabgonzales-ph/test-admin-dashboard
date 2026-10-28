"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Bell, InfoIcon, MessageSquareTextIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { MIN_ELIGIBLE, type Finding } from "@/backend/types/csm/csmInsights";
import { THEME_LABEL } from "@/backend/utils/csm/csmInsightsPackage";
import type { ThemeTally } from "@/backend/utils/csm/csmCommentCounts";
import type { InsightsPayload } from "../useinsights";

const AUTO_HIDE_MS = 4000;
const SHOWN_KEY = "csm-insights-alerts-shown";

// sessionStorage can throw (private mode, blocked storage), so fail safe and just show the alerts.
const wasShown = () => {
  try { return sessionStorage.getItem(SHOWN_KEY) === "1"; } catch { return false; }
};
const markShown = () => {
  try { sessionStorage.setItem(SHOWN_KEY, "1"); } catch { /* ignore */ }
};

const minFor = (f: Finding) =>
  MIN_ELIGIBLE[f.kind === "service" ? "service" : f.kind === "cc" ? "cc" : "sqd"];

type AlertItem = { id: string; icon: ReactNode; title: string; body: ReactNode };

function buildAlerts(payload: InsightsPayload): AlertItem[] {
  const items: AlertItem[] = [];
  const { analysis, comments } = payload;

  if (analysis.notEnoughData.length > 0) {
    items.push({
      id: "not-enough-data",
      icon: <InfoIcon />,
      title: "Not enough data",
      body: (
        <ul className="list-inside list-disc space-y-0.5">
          {analysis.notEnoughData.map((f) => (
            <li key={f.id}>
              {f.label}, {f.nEligible} {f.nEligible === 1 ? "answer" : "answers"} (needs {minFor(f)})
            </li>
          ))}
        </ul>
      ),
    });
  }

  if (comments) {
    const lines: ReactNode[] = [];
    if (comments.status.pending > 0) {
      lines.push(
        <p key="pending">
          {comments.status.pending} {comments.status.pending === 1 ? "comment is" : "comments are"} not yet
          analyzed. Regenerate to continue.
        </p>,
      );
    }
    if (comments.status.error) {
      lines.push(<p key="error">Comment analysis was unavailable, so comment mentions may be incomplete.</p>);
    }
    if (comments.counts.unlinked.length > 0) {
      lines.push(
        <p key="unlinked">
          Other topics mentioned:{" "}
          {comments.counts.unlinked
            .map((t: ThemeTally) => `${THEME_LABEL[t.theme]} (${t.positive + t.neutral + t.negative})`)
            .join(", ")}
          .
        </p>,
      );
    }
    if (lines.length > 0) {
      items.push({
        id: "comments",
        icon: <MessageSquareTextIcon />,
        title: "Comments",
        body: <div className="space-y-1">{lines}</div>,
      });
    }
  }

  return items;
}

// Auto-shows the alerts for 4 seconds, only the first time results are ready in a browser
// session. After that the bell button shows them on demand. The timer pauses while an alert
// is hovered or focused.
export function useAlerts(payload: InsightsPayload | null) {
  const alerts = useMemo(() => (payload ? buildAlerts(payload) : []), [payload]);
  const hasAlerts = alerts.length > 0;
  const key = payload?.generated_at ?? null;

  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!hasAlerts) {
      setVisible(false);
      return;
    }
    if (!wasShown()) {
      markShown();
      setPaused(false);
      setVisible(true); // auto-show only the first time this session
    }
    // otherwise leave it as is. The bell still shows the alerts on demand.
  }, [key, hasAlerts]);

  useEffect(() => {
    if (!visible || paused) return;
    const t = setTimeout(() => setVisible(false), AUTO_HIDE_MS);
    return () => clearTimeout(t);
  }, [visible, paused]);

  const toggle = () => {
    setPaused(false);
    setVisible((v) => !v);
  };

  return { alerts, visible, toggle, setPaused };
}

export type AlertsState = ReturnType<typeof useAlerts>;

/* Bell button for the panel header, placed left of the close button */
export function AlertsButton({ state }: { state: AlertsState }) {
  const { alerts, visible, toggle } = state;
  const count = alerts.length;
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={count === 0}
      aria-pressed={visible}
      aria-label={count === 0 ? "No alerts" : `Show alerts (${count})`}
      className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Bell className="h-4 w-4" aria-hidden="true" />
      {count > 0 && (
        <span aria-hidden="true" className="absolute right-1 top-1 h-2 w-2 rounded-full bg-emerald-600 ring-2 ring-white" />
      )}
    </button>
  );
}

/* Overlay at the top right of the scroll area, two thirds of the panel width */
export function AlertsStack({ state }: { state: AlertsState }) {
  const { alerts, visible, setPaused } = state;
  const reduceMotion = useReducedMotion();

  return (
    <AnimatePresence>
      {visible && alerts.length > 0 && (
        <motion.div
          key="alerts"
          role="status"
          aria-live="polite"
          initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
          animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
          transition={{ duration: reduceMotion ? 0 : 0.2 }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className="absolute right-4 top-3 z-10 w-2/3 space-y-1.5 sm:right-6"
        >
          {alerts.map((a) => (
            <Alert
              key={a.id}
              className="gap-x-2 border-emerald-600 bg-white px-3 py-2 shadow-md [&>svg]:size-4.5 [&>svg]:text-emerald-600"
            >
              {a.icon}
              <AlertTitle className="text-sm font-medium leading-5 text-emerald-700">{a.title}</AlertTitle>
              <AlertDescription className="text-xs leading-4">{a.body}</AlertDescription>
            </Alert>
          ))}
        </motion.div>
      )}
    </AnimatePresence>
  );
}