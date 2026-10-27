export const THEMES = [
  "waiting_time", "requirements_mismatch", "complicated_process",
  "hard_to_find_info", "fees_costs", "fairness_security",
  "staff_courtesy", "staff_slow", "request_denied_or_unmet",
  "physical_facilities", "online_system", "other",
] as const;
export type Theme = (typeof THEMES)[number];

export type ThemeSentiment = "positive" | "neutral" | "negative";
export type CommentSentiment = ThemeSentiment | "mixed";

export const MAX_THEMES = 3;
export const MAX_SUGGESTION_CHARS = 300;
export const MAX_BATCH = 40;

export interface ClassifierInput { id: number; text: string }

export interface ClassifiedComment {
  id: number;
  sentiment: CommentSentiment;
  themes: { theme: Theme; sentiment: ThemeSentiment }[];
  has_suggestion: boolean;
  suggestion_text: string | null;
}