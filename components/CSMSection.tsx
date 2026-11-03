"use client";

import { useRef, useState } from "react";
import { BarChart3, PenLine } from "lucide-react";
import DashboardTab from "./csm/DashboardTab";
import ManualEntryTab from "./csm/ManualEntryTab";

type Tab = "report" | "entry";

const TABS: { id: Tab; label: string; icon: typeof BarChart3 }[] = [
  { id: "report", label: "Dashboard", icon: BarChart3 },
  { id: "entry", label: "Manual Entry", icon: PenLine },
];

export default function CSMSection({ initialTab = "report" }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length;
    setTab(TABS[next].id);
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
              onClick={() => setTab(t.id)}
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
        {tab === "report" ? <DashboardTab /> : <ManualEntryTab />}
      </div>
    </div>
  );
}