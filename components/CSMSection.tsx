"use client";

import { useEffect, useRef, useState } from "react";
import { BarChart3, PenLine } from "lucide-react";
import DashboardTab from "./csm/DashboardTab";
import ManualEntryTab, { type DashboardTarget } from "./csm/ManualEntryTab";

type Tab = "report" | "entry";

const TABS: { id: Tab; label: string; icon: typeof BarChart3 }[] = [
  { id: "report", label: "Dashboard", icon: BarChart3 },
  { id: "entry", label: "Manual Entry", icon: PenLine },
];

// The layout may scroll inside its own container instead of the window, so find
// whichever ancestor actually scrolls (falls back to the window).
function findScroller(from: HTMLElement | null): HTMLElement | Window {
  let el = from?.parentElement ?? null;
  while (el) {
    if (el.scrollHeight > el.clientHeight && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el;
    el = el.parentElement;
  }
  return window;
}

const getTop = (s: HTMLElement | Window) => (s instanceof Window ? s.scrollY : s.scrollTop);
const setTop = (s: HTMLElement | Window, y: number) => s.scrollTo({ top: y, behavior: "instant" as ScrollBehavior });

export default function CSMSection({ initialTab = "report" }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  // A tab mounts the first time it is opened and then stays mounted (just hidden), so the
  // Dashboard keeps its filters and date range and Manual Entry keeps its draft.
  const [visited, setVisited] = useState<Record<Tab, boolean>>({
    report: initialTab === "report",
    entry: initialTab === "entry",
  });
  // View the Dashboard should open on when reached from the Manual Entry Actions Menu.
  const [target, setTarget] = useState<DashboardTarget | undefined>();
  // DashboardTab reads `initialTarget` once on mount, so bumping this key remounts it.
  const [dashKey, setDashKey] = useState(0);

  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollTops = useRef<Record<Tab, number>>({ report: 0, entry: 0 });
  const restoreScroll = useRef(false);

  const go = (next: Tab) => {
    if (next === tab) return;
    scrollTops.current[tab] = getTop(findScroller(rootRef.current)); // remember where we were
    restoreScroll.current = true;
    setVisited((v) => (v[next] ? v : { ...v, [next]: true }));
    setTab(next);
  };

  // After the other tab is shown, put the page back where it was last left.
  useEffect(() => {
    if (!restoreScroll.current) return;
    restoreScroll.current = false;
    setTop(findScroller(rootRef.current), scrollTops.current[tab]);
  }, [tab]);

  const selectTab = (id: Tab) => go(id);

  // Called from the Manual Entry Actions Menu: switch to the Dashboard and open that view.
  // This remounts the Dashboard (its filters reset) because it only reads the target on mount.
  const openDashboard = (t: DashboardTarget) => {
    setTarget(t);
    setDashKey((k) => k + 1);
    scrollTops.current.report = 0;
    go("report");
  };

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    selectTab(TABS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div ref={rootRef}>
      <div role="tablist" aria-label="Client Satisfaction" className="flex gap-1 border-b border-slate-200">
        {TABS.map((t, i) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              ref={(el) => { refs.current[i] = el; }}
              role="tab"
              id={`csm-tab-${t.id}`}
              aria-selected={active}
              aria-controls={`csm-panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(t.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/30 ${
                active
                  ? "border-emerald-600 text-emerald-700"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id="csm-panel-report"
        aria-labelledby="csm-tab-report"
        hidden={tab !== "report"}
        className="pt-2"
      >
        {visited.report && <DashboardTab key={dashKey} initialTarget={target} active={tab === "report"} />}
      </div>

      <div
        role="tabpanel"
        id="csm-panel-entry"
        aria-labelledby="csm-tab-entry"
        hidden={tab !== "entry"}
        className="pt-2"
      >
        {visited.entry && <ManualEntryTab onOpenDashboard={openDashboard} active={tab === "entry"} />}
      </div>
    </div>
  );
}