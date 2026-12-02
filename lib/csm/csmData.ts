"use client";

import { useSyncExternalStore } from "react";

/* ---------- Session cache for rarely-changing fetches ---------- */

// `v` holds the resolved value once the request has finished, so peekMemo can answer synchronously.
const store = new Map<string, { t: number; p: Promise<unknown>; v?: { value: unknown } }>();

/**
 * Runs `load` once per key and shares the result (and any in-flight request) with every caller
 * until `ttlMs` passes. Failed requests are never cached.
 */
export function memoFetch<T>(key: string, load: () => Promise<T>, ttlMs = 5 * 60_000): Promise<T> {
  const hit = store.get(key);
  if (hit && Date.now() - hit.t < ttlMs) return hit.p as Promise<T>;
  const p = load();
  store.set(key, { t: Date.now(), p });
  p.then(
    (value) => {
      const e = store.get(key);
      if (e && e.p === p) e.v = { value }; // skipped if the entry was cleared or replaced meanwhile
    },
    () => {
      if (store.get(key)?.p === p) store.delete(key);
    },
  );
  return p;
}

/**
 * The finished value for `key` if it is cached, resolved and younger than `ttlMs`; otherwise undefined.
 * Lets a hook show cached data on its first render instead of flashing a loading state.
 */
export function peekMemo<T>(key: string, ttlMs = 5 * 60_000): { value: T } | undefined {
  const hit = store.get(key);
  if (!hit || !hit.v || Date.now() - hit.t >= ttlMs) return undefined;
  return hit.v as { value: T };
}

/* ---------- Response logs cache ---------- */
// Log rows hold respondent PII (names, contact numbers, emails), so they are kept in memory only:
// never in localStorage, sessionStorage or an HTTP cache. Keys start with "csm:logs", so
// bumpCsmData() and clearMemo() (logout) clear them. Each entry is the loaded pages of one range.

type LogsEntry<R, C> = { rows: R[]; cursor: C | null; t: number };

const logsStore = new Map<string, LogsEntry<unknown, unknown>>();
const LOGS_STORE_MAX = 10; // ranges kept; the oldest written is evicted first

/** The cached entry for `key`, or undefined when missing or older than `maxAgeMs` (then it is dropped). */
export function getLogsCache<R, C>(key: string, maxAgeMs: number): LogsEntry<R, C> | undefined {
  const hit = logsStore.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.t > maxAgeMs) {
    logsStore.delete(key);
    return undefined;
  }
  return hit as LogsEntry<R, C>;
}

export function setLogsCache<R, C>(key: string, entry: LogsEntry<R, C>) {
  logsStore.delete(key); // re-insert so the Map order is write order
  logsStore.set(key, entry as LogsEntry<unknown, unknown>);
  while (logsStore.size > LOGS_STORE_MAX) {
    const oldest = logsStore.keys().next().value;
    if (oldest === undefined) break;
    logsStore.delete(oldest);
  }
}

/** Drop cached entries whose key starts with `prefix` (all of them when omitted). Call on logout. */
export function clearMemo(prefix = "") {
  for (const k of [...store.keys()]) if (k.startsWith(prefix)) store.delete(k);
  for (const k of [...logsStore.keys()]) if (k.startsWith(prefix)) logsStore.delete(k);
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
  clearMemo("csm:logs"); // cleared before the listeners run, so refetching hooks start from a miss
  clearMemo("csm:ranking"); // a new response changes the office ratings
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