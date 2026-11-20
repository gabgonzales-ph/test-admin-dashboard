"use client";

import { useSyncExternalStore } from "react";

/* ---------- Session cache for rarely-changing fetches ---------- */

const store = new Map<string, { t: number; p: Promise<unknown> }>();

/**
 * Runs `load` once per key and shares the result (and any in-flight request) with every caller
 * until `ttlMs` passes. Failed requests are never cached.
 */
export function memoFetch<T>(key: string, load: () => Promise<T>, ttlMs = 5 * 60_000): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.p as Promise<T>;
  const p = load();
  store.set(key, { t: Date.now(), p });
  p.catch(() => {
    if (store.get(key)?.p === p) store.delete(key);
  });
  return p;
}

/** Drop cached entries whose key starts with `prefix` (all of them when omitted). Call on logout. */
export function clearMemo(prefix = "") {
  for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.delete(k);
}

/* ---------- "CSM data changed" signal ---------- */

let version = 0;
const listeners = new Set<() => void>();

/**
 * Call after anything that changes CSM statistics (for example a saved Manual Entry).
 * Dashboard hooks that read `useCsmDataVersion()` refetch, even while their tab is hidden,
 * so the numbers are already fresh when the Dashboard is opened.
 */
export function bumpCsmData() {
  version += 1;
  clearMemo("csm:years"); // a previous-year entry can add a new year
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

export function useCsmDataVersion() {
  return useSyncExternalStore(subscribe, () => version, () => 0);
}
