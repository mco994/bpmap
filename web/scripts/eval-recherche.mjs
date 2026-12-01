import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { searchKeys } from "../src/lib/ia/config.ts";
import {
  OFF_TOPIC_QUESTIONS,
  REFERENCE_QUESTIONS,
  REFERENCE_TOP,
  meetsExpectation,
} from "../src/lib/ia/reference-questions.ts";
import { isSearchable } from "../src/lib/ia/retrieval.ts";
import { answerQuestion, hasVectors, questionEmbedder } from "../src/lib/ia/search.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, "..", "..", "shared", "src", "data");
const festivals = JSON.parse(readFileSync(path.join(dataDir, "festivals.json"), "utf8"));
const index = JSON.parse(readFileSync(path.join(dataDir, "embeddings.json"), "utf8"));
const keys = searchKeys();

if (!keys) {
  console.error("✖ VOYAGE_API_KEY et ANTHROPIC_API_KEY sont requis pour l'évaluation.");
  process.exit(2);
}
if (!hasVectors(index)) {
  console.error("✖ Catalogue non vectorisé : lancer d'abord npm run build:embeddings --workspace web.");
  process.exit(2);
}

const now = new Date();
const known = new Set(festivals.map((festival) => festival.id));
const deps = {
  festivals,
  index,
  now,
  embedQuestion: questionEmbedder(keys.voyageApiKey),
  client: new Anthropic({ apiKey: keys.anthropicApiKey, maxRetries: 1 }),
};

let failures = 0;
let skipped = 0;

function report(ok, label, detail) {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✖"} ${label}${detail ? ` — ${detail}` : ""}`);
}

function onlyKnownEvents(result) {
  return result.evenements.every((cited) => known.has(cited.festival.id));
}

for (const { question, attendu } of REFERENCE_QUESTIONS) {
  const candidates = festivals.filter(
    (festival) => isSearchable(festival, now) && meetsExpectation(festival, attendu),
  );
  if (candidates.length === 0) {
    skipped += 1;
    console.log(`· « ${question} » ignorée : aucun événement du catalogue ne remplit ce critère aujourd'hui.`);
    continue;
  }
  const result = await answerQuestion(question, deps);
  const cited = result.evenements.slice(0, REFERENCE_TOP).map((entry) => entry.festival);
  const found = cited.some((festival) => meetsExpectation(festival, attendu));
  report(
    found && onlyKnownEvents(result) && result.reponse !== null,
    `« ${question} »`,
    `${result.evenements.map((entry) => entry.festival.slug).join(", ") || "aucun événement"}`,
  );
}

for (const question of OFF_TOPIC_QUESTIONS) {
  const result = await answerQuestion(question, deps);
  report(
    result.evenements.length === 0 && onlyKnownEvents(result),
    `hors sujet « ${question} »`,
    result.evenements.length === 0 ? "aucun événement cité" : "des événements ont été cités",
  );
}

console.log(
  `${failures === 0 ? "✓" : "✖"} Évaluation : ${failures} échec(s), ${skipped} question(s) ignorée(s).`,
);
process.exit(failures === 0 ? 0 : 1);
