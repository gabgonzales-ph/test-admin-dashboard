"use client";

import { useEffect, useRef, useCallback } from "react";

const IDLE_TIMEOUT_MS = 60 * 1000;
const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;

const ACTIVITY_EVENTS = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];

export function useSessionTimeout({
  onLogout,
  enabled,
}: {
  onLogout: () => void;
  enabled: boolean;
}) {
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const absoluteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onLogoutRef = useRef(onLogout);

  useEffect(() => { onLogoutRef.current = onLogout; }, [onLogout]);

  const logout = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    if (absoluteTimer.current) clearTimeout(absoluteTimer.current);
    onLogoutRef.current();
  }, []);

  const resetIdleTimer = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(logout, IDLE_TIMEOUT_MS);
  }, [logout]);

  useEffect(() => {
    if (!enabled) return;

    console.log("[SESSION] Initialized");
    absoluteTimer.current = setTimeout(logout, ABSOLUTE_TIMEOUT_MS);
    resetIdleTimer();

    const handleActivity = () => resetIdleTimer();
    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, handleActivity, { passive: true }));

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        sessionStorage.setItem("tab_hidden_at", Date.now().toString());
      } else {
        const hiddenAt = sessionStorage.getItem("tab_hidden_at");
        if (hiddenAt && Date.now() - parseInt(hiddenAt, 10) >= IDLE_TIMEOUT_MS) {
          logout();
          return;
        }
        sessionStorage.removeItem("tab_hidden_at");
        resetIdleTimer();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (idleTimer.current) clearTimeout(idleTimer.current);
      if (absoluteTimer.current) clearTimeout(absoluteTimer.current);
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, handleActivity));
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, resetIdleTimer, logout]);
}