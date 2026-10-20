import { GoogleGenAI, Type } from "@google/genai";
import type { InsightsPackage } from "@/backend/types/csm/csmInsights";

export const GEMINI_MODEL = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
const TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS ?? 15000);

const SYSTEM_PROMPT = `You write the narrative for a Client Satisfaction Measurement report of a Philippine city government office. You receive DATA as JSON. Code has already computed every figure, tier, priority and the list of allowed focus areas. You only put them into words.

Rules:
1. Use only numbers that appear in DATA. Write them as digits, with a % sign for scores. Do not write any other number: no counts of items (name the items instead), no dates, no years.
2. Refer to items by their "label". Reference them in findingIds by their "id". Never invent an id.
3. Write tier names exactly as given (Outstanding, Very Satisfactory, Satisfactory, Fair, Poor). Never change an item's tier.
4. Return 3 to 5 insights. Each has "text" and "findingIds" (at least one id from DATA).
5. Return exactly one suggestion for every finding whose allowedFocusAreas is not empty, and none for any other finding.
6. Each suggestion's text must state the item's label, its score and its tier. Use only focus areas from that item's allowedFocusAreas, and copy each one you use verbatim into focusAreasUsed.
7. Suggestions name areas to review. Never tell the office what it must do, and never state a cause.
8. Describe Outstanding items as practices to keep and do not write suggestions for them. Describe Very Satisfactory items only as items to monitor, never as practices to keep.
9. If a finding has verySmallSample true, any text that mentions it must include the exact phrase "based on only N answers", where N is its nEligible.
10. Do not mention comments, year-over-year change, or anything not in DATA.
11. Write plain English in a neutral, professional tone.`;

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    insights: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          findingIds: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["text", "findingIds"],
      },
    },
    suggestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          findingId: { type: Type.STRING },
          text: { type: Type.STRING },
          focusAreasUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ["findingId", "text", "focusAreasUsed"],
      },
    },
  },
  required: ["summary", "insights", "suggestions"],
};

let client: GoogleGenAI | null = null;
function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY; // server-side only, never NEXT_PUBLIC_
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set.");
  client ??= new GoogleGenAI({ apiKey, httpOptions: { timeout: TIMEOUT_MS } });
  return client;
}

// The only function that talks to Gemini. Switching provider or tier is a change in this file.
export async function generate(pkg: InsightsPackage, previousErrors?: string[]): Promise<unknown> {
  const parts = [`DATA:\n${JSON.stringify(pkg)}`];
  if (previousErrors?.length) {
    parts.push(
      `Your previous answer was rejected for these reasons. Fix every one and return the complete JSON again:\n- ${previousErrors.join("\n- ")}`,
    );
  }
  const debug = process.env.GEMINI_DEBUG === "1";
  const t0 = Date.now();
  const res = await getClient()
    .models.generateContent({
      model: GEMINI_MODEL,
      contents: parts.join("\n\n"),
      config: {
        systemInstruction: SYSTEM_PROMPT,
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
      },
    })
    .catch((e: unknown) => {
      if (debug) console.error(`[GEMINI] ${GEMINI_MODEL} failed after ${Date.now() - t0}ms:`, e);
      throw e;
    });
  if (debug) console.log(`[GEMINI] ${GEMINI_MODEL} ok in ${Date.now() - t0}ms`, JSON.stringify(res.usageMetadata));
  try {
    return JSON.parse(res.text ?? "");
  } catch {
    return null;
  }
}