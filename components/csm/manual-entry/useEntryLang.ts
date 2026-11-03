"use client";

import { useCallback, useState } from "react";
import type { Lang } from "./content";

// Stored in this browser, so it survives refreshes and logging out/in.
// English is the default.
const KEY = "csm-entry-lang";

const read = (): Lang => {
  try {
    return window.localStorage.getItem(KEY) === "tl" ? "tl" : "en";
  } catch {
    return "en";
  }
};

export function useEntryLang() {
  // The CSM section only renders after the page has mounted on the client,
  // so reading localStorage in the initializer cannot cause a hydration mismatch.
  const [lang, setLangState] = useState<Lang>(() => (typeof window === "undefined" ? "en" : read()));

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(KEY, next);
    } catch {
      /* storage unavailable (private mode): the choice just lasts for this session */
    }
  }, []);

  return [lang, setLang] as const;
}