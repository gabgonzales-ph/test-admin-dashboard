"use client";

import { useEffect, useId, useRef, useState } from "react";
import BorderGlow from "../../react-bits/BorderGlow";

/* ---------- Floating Insights button (round, bottom-right of the screen) ---------- */

export type InsightsFabProps = {
  onOpen: () => void;
  open: boolean;
  disabled?: boolean;
  disabledReason?: string;
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
};

// How long the tooltip stays after the button is clicked.
const TOOLTIP_HIDE_DELAY_MS = 2000;

// Gemini-style four-point sparkle.
function GeminiIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 0C12.6 6.6 17.4 11.4 24 12C17.4 12.6 12.6 17.4 12 24C11.4 17.4 6.6 12.6 0 12C6.6 11.4 11.4 6.6 12 0Z" />
    </svg>
  );
}

export function InsightsFab({ onOpen, open, disabled = false, disabledReason, buttonRef }: InsightsFabProps) {
  const tooltipId = useId();
  const [tipVisible, setTipVisible] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  };

  useEffect(() => clearTimer, []);

  const showTip = () => {
    clearTimer();
    setTipVisible(true);
  };

  const hideTip = () => {
    clearTimer();
    setTipVisible(false);
  };

  const handleClick = () => {
    // Keep the tooltip briefly, then fade it out even if the pointer or focus stays on the button.
    showTip();
    hideTimer.current = setTimeout(() => setTipVisible(false), TOOLTIP_HIDE_DELAY_MS);
    onOpen();
  };

  return (
    <div
      className="fixed bottom-6 right-6 z-40"
      onMouseEnter={showTip}
      onMouseLeave={hideTip}
    >
      {/* Drop shadow lives on a wrapper so it follows the round shape */}
      <div className="rounded-full shadow-[0_5px_20px_-5px_rgba(15,23,42,0.35),0_8px_10px_-6px_rgba(15,23,42,0.25)]">
        <BorderGlow
          backgroundColor="#ffffff"
          borderRadius={9999}
          glowRadius={24}
          glowColor="160 84 39"
          colors={["#34d399", "#10b981", "#38bdf8"]}
          edgeSensitivity={30}
          coneSpread={25}
          fillOpacity={0.4}
          animated
        >
          <button
            ref={buttonRef}
            type="button"
            onClick={handleClick}
            onFocus={(e) => {
              // Only keyboard focus reveals the tooltip; focus returned after closing the panel does not.
              if (e.currentTarget.matches(":focus-visible")) showTip();
            }}
            onBlur={hideTip}
            disabled={disabled}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label="Generate Insights"
            aria-describedby={tooltipId}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-transparent text-slate-700 hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          >
            <GeminiIcon className="h-6 w-6" />
          </button>
        </BorderGlow>
      </div>

      <span
        id={tooltipId}
        role="tooltip"
        className={`pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-4 py-1.5 text-sm font-medium text-white shadow-lg transition-opacity duration-150 ${
          tipVisible ? "opacity-100" : "opacity-0"
        }`}
      >
        {disabled && disabledReason ? disabledReason : "Generate Insights"}
      </span>
    </div>
  );
}