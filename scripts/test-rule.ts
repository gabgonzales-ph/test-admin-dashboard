import { classifyComments } from "@/backend/utils/csm/csmGemini";
import { validateClassification } from "@/backend/utils/csm/csmCommentValidator";

// expected: what a careful human would label the comment-level sentiment
const CASES: { text: string; expected: string; group: string }[] = [
  // Target group: request with no praise or complaint -> neutral
  { text: "Sana dagdagan ang upuan sa waiting area.", expected: "neutral", group: "request-only" },
  { text: "Please add a drinking water dispenser.", expected: "neutral", group: "request-only" },
  { text: "Sana po magkaroon ng online appointment.", expected: "neutral", group: "request-only" },
  { text: "Suggest adding more signage near the entrance.", expected: "neutral", group: "request-only" },
  { text: "Pwede po bang magdagdag ng counter para sa senior citizens?", expected: "neutral", group: "request-only" },
  { text: "Maglagay sana ng electric fan sa waiting area.", expected: "neutral", group: "request-only" },
  // Controls: should NOT change
  { text: "Ang tagal ng pila, sana dagdagan ang staff.", expected: "negative", group: "complaint+request" },
  { text: "Hirap hanapin ang opisina. Sana magdagdag ng signage.", expected: "negative", group: "complaint+request" },
  { text: "Napakabait ng staff, sana ipagpatuloy nila.", expected: "positive", group: "praise+request" },
  { text: "Great service, keep it up! Maybe add more chairs.", expected: "positive", group: "praise+request" },
  { text: "Okay naman po.", expected: "positive", group: "plain" },
  { text: "Hindi mabilis ang proseso.", expected: "negative", group: "plain" },
  { text: "Mabait ang staff pero sobrang tagal ng process.", expected: "mixed", group: "plain" },
];

const RUNS = 3;

async function main() {
  const inputs = CASES.map((c, i) => ({ id: i + 1, text: c.text }));
  const results: Map<number, string>[] = [];

  for (let r = 0; r < RUNS; r++) {
    const raw = await classifyComments(inputs);
    const { valid, failed } = validateClassification(inputs.map((i) => i.id), raw);
    if (failed.length) console.log(`run ${r + 1}: ${failed.length} failed validation`);
    results.push(new Map(valid.map((v) => [v.id, v.sentiment])));
  }

  const byGroup: Record<string, { ok: number; total: number }> = {};
  CASES.forEach((c, i) => {
    const labels = results.map((m) => m.get(i + 1) ?? "FAIL");
    const hits = labels.filter((l) => l === c.expected).length;
    const stable = new Set(labels).size === 1 ? "stable" : "UNSTABLE";
    console.log(
      `${hits === RUNS ? "ok  " : "MISS"} [${c.group}] exp=${c.expected} got=${labels.join(",")} ${stable} | ${c.text.slice(0, 45)}`,
    );
    const g = (byGroup[c.group] ??= { ok: 0, total: 0 });
    g.ok += hits;
    g.total += RUNS;
  });

  console.log("\nSummary (correct label-runs / total):");
  for (const [g, v] of Object.entries(byGroup)) console.log(`  ${g}: ${v.ok}/${v.total}`);
}

main().catch((e) => { console.error(e); process.exit(1); });