"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { LayoutGrid } from "lucide-react";
import BorderGlow from "@/components/react-bits/BorderGlow";

/* ---------- Floating actions menu (round cog, bottom-right of the screen) ---------- */

export type FabAction = {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
  disabled?: boolean;
  disabledReason?: string;
  // Marks a toggle that is currently on (e.g. the ranking view).
  active?: boolean;
};

export type ActionsFabProps = {
  // Listed top-to-bottom as they appear above the cog.
  actions: FabAction[];
  buttonRef?: React.RefObject<HTMLButtonElement | null>;
};

// Gemini-style four-point sparkle (lucide has no Gemini icon).
export function GeminiIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 0C12.6 6.6 17.4 11.4 24 12C17.4 12.6 12.6 17.4 12 24C11.4 17.4 6.6 12.6 0 12C6.6 11.4 11.4 6.6 12 0Z" />
    </svg>
  );
}

const STAGGER_S = 0.05;

export function ActionsFab({ actions, buttonRef }: ActionsFabProps) {
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const pointerType = useRef<string>("mouse");
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();
  const reduceMotion = useReducedMotion();

  const hasActions = actions.length > 0;

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };
  useEffect(() => clearCloseTimer, []);

  // Mouse: reveal on hover, collapse shortly after the pointer leaves (short delay avoids flicker).
  const handlePointerEnter = (e: React.PointerEvent) => {
    pointerType.current = e.pointerType;
    if (e.pointerType !== "mouse") return;
    clearCloseTimer();
    setOpen(true);
  };
  const handlePointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };

  // Nothing to show (e.g. archive mode): make sure the menu is closed.
  useEffect(() => {
    if (!hasActions) setOpen(false);
  }, [hasActions]);

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        // `focus` on the cog is handled below via the ref the parent passes in.
        (buttonRef?.current ?? null)?.focus();
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, buttonRef]);

  if (!hasActions) return null;

  const choose = (a: FabAction) => {
    if (a.disabled) return;
    setOpen(false); // cog rotates back counter-clockwise
    a.onSelect();
  };

  const count = actions.length;

  return (
    <div
      ref={containerRef}
      className="fixed bottom-6 right-6 z-40 flex flex-col items-end gap-3"
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
    >
      <AnimatePresence>
        {open && (
          <motion.ul
            id={menuId}
            role="menu"
            aria-label="Report actions"
            className="flex flex-col items-end gap-2.5"
            initial="hidden"
            animate="visible"
            exit="hidden"
          >
            {actions.map((a, i) => {
              const Icon = a.icon;
              // Items closest to the cog appear first, so the menu unfolds upward.
              const fromCog = count - 1 - i;
              return (
                <motion.li
                  key={a.id}
                  role="none"
                  variants={{
                    hidden: {
                      opacity: 0,
                      y: reduceMotion ? 0 : 16,
                      scale: reduceMotion ? 1 : 0.9,
                      transition: {
                        duration: reduceMotion ? 0 : 0.16,
                        delay: reduceMotion ? 0 : i * STAGGER_S, // collapse top-first, back toward the cog
                      },
                    },
                    visible: {
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      transition: {
                        type: "spring",
                        stiffness: 420,
                        damping: 30,
                        delay: reduceMotion ? 0 : fromCog * STAGGER_S,
                      },
                    },
                  }}
                  style={{ transformOrigin: "bottom right" }}
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => choose(a)}
                    disabled={a.disabled}
                    aria-pressed={a.active === undefined ? undefined : a.active}
                    title={a.disabled ? a.disabledReason : undefined}
                    className="flex items-center gap-2 whitespace-nowrap rounded-md border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.35)] hover:bg-emerald-50 hover:text-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                  >
                    <Icon className="h-4 w-4" />
                    {a.label}
                  </button>
                </motion.li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>

      {/* Drop shadow lives on a wrapper so it follows the round shape */}
      <div className="group relative rounded-full shadow-[0_10px_25px_-5px_rgba(15,23,42,0.35),0_8px_10px_-6px_rgba(15,23,42,0.25)]">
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
            onClick={(e) => {
              // Hovering already opens it for a mouse; click toggles for touch and keyboard (detail === 0).
              if (e.detail !== 0 && pointerType.current === "mouse") setOpen(true);
              else setOpen((v) => !v);
            }}
            aria-haspopup="menu"
            aria-expanded={open}
            aria-controls={open ? menuId : undefined}
            aria-describedby={tooltipId}
            aria-label={open ? "Close actions menu" : "Open actions menu"}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-transparent text-slate-700 hover:text-emerald-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
          >
            {/* Clockwise on open, counter-clockwise back on close */}
            <motion.span
              className="flex"
              animate={{ rotate: open ? 180 : 0 }}
              transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 160, damping: 20 }}
            >
              <LayoutGrid className="h-6 w-6" aria-hidden="true" />
            </motion.span>
          </button>
        </BorderGlow>

        {/* Hover hint for the cog itself */}
        <span
          id={tooltipId}
          role="tooltip"
          className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-sm bg-slate-900 px-4 py-1.5 text-xs font-medium text-white shadow-lg transition-opacity duration-150 opacity-0 group-hover:opacity-100"
        >
          Actions Menu
        </span>
      </div>
    </div>
  );
}