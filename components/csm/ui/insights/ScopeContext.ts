import { createContext } from "react";

export type InsightsScope = { officeId: string; dateFrom: string; dateTo: string };

// Lets the comment lists and the suggestion box know the current filter
// without threading props through every card.
export const ScopeContext = createContext<InsightsScope>({ officeId: "", dateFrom: "", dateTo: "" });