"use client";

import { useRef, useState } from "react";
import { BarChart3, PenLine } from "lucide-react";
import DashboardTab from "./csm/DashboardTab";
import ManualEntryTab, { type DashboardTarget } from "./csm/ManualEntryTab";

type Tab = "report" | "entry";

const TABS: { id: Tab; label: string; icon: typeof BarChart3 }[] = [
  { id: "report", label: "Dashboard", icon: BarChart3 },
  { id: "entry", label: "Manual Entry", icon: PenLine },
];

export default function CSMSection({ initialTab = "report" }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  // View the Dashboard should open on when reached from the Manual Entry Actions Menu.
  const [target, setTarget] = useState<DashboardTarget | undefined>();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  // Choosing the Dashboard tab yourself always starts on the plain dashboard.
  const selectTab = (id: Tab) => {
    if (id === "report") setTarget(undefined);
    setTab(id);
  };

  // Called from the Manual Entry Actions Menu: switch to the Dashboard and open that view.
  const openDashboard = (t: DashboardTarget) => {
    setTarget(t);
    setTab("report");
  };

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    selectTab(TABS[next].id);
    refs.current[next]?.focus();
  };

  return (
    <div>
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

      <div role="tabpanel" id={`csm-panel-${tab}`} aria-labelledby={`csm-tab-${tab}`} className="pt-2">
        {tab === "report" ? (
          <DashboardTab initialTarget={target} />
        ) : (
          <ManualEntryTab onOpenDashboard={openDashboard} />
        )}
      </div>
    </div>
  );
}