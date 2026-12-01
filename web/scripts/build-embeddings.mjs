import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { EMBEDDING_DIMENSION, EMBEDDING_MODEL, EMPTY_EMBEDDING_INDEX } from "@bpmap/shared";
import {
  completeIndex,
  planIndex,
  serializeEmbeddingIndex,
  serializeSimilarityIndex,
  similaritiesFor,
} from "../src/lib/ia/indexing.ts";
import { embedTexts } from "../src/lib/ia/voyage.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, "..", "..", "shared", "src", "data");
const festivalsPath = path.join(dataDir, "festivals.json");
const embeddingsPath = path.join(dataDir, "embeddings.json");
const similaritiesPath = path.join(dataDir, "similarities.json");
const BATCH_SIZE = 100;

function readJson(file, fallback) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

async function embedPending(pending, apiKey) {
  const vectors = [];
  let totalTokens = 0;
  for (let start = 0; start < pending.length; start += BATCH_SIZE) {
    const batch = pending.slice(start, start + BATCH_SIZE);
    const result = await embedTexts({
      texts: batch.map((item) => item.text),
      inputType: "document",
      model: EMBEDDING_MODEL,
      dimension: EMBEDDING_DIMENSION,
      apiKey,
    });
    vectors.push(...result.vectors);
    totalTokens += result.totalTokens;
  }
  return { vectors, totalTokens };
}

const festivals = JSON.parse(readFileSync(festivalsPath, "utf8"));
const previous = readJson(embeddingsPath, EMPTY_EMBEDDING_INDEX);
const plan = planIndex(festivals, previous, EMBEDDING_MODEL, EMBEDDING_DIMENSION);
const apiKey = process.env.VOYAGE_API_KEY?.trim();

if (plan.pending.length === 0 && plan.removed.length === 0) {
  console.log("· Vecteurs : catalogue inchangé, rien à calculer.");
  process.exit(0);
}

if (plan.pending.length > 0 && !apiKey) {
  console.log(
    `· Vecteurs : VOYAGE_API_KEY absent, ${plan.pending.length} événement(s) non vectorisé(s), fichiers laissés tels quels.`,
  );
  process.exit(0);
}

try {
  const { vectors, totalTokens } =
    plan.pending.length > 0
      ? await embedPending(plan.pending, apiKey)
      : { vectors: [], totalTokens: 0 };
  const index = completeIndex(plan, vectors, EMBEDDING_MODEL, EMBEDDING_DIMENSION);
  writeFileSync(embeddingsPath, serializeEmbeddingIndex(index));
  writeFileSync(similaritiesPath, serializeSimilarityIndex(similaritiesFor(index)));
  console.log(
    `✓ Vecteurs : ${plan.pending.length} calculé(s), ${Object.keys(plan.kept).length} conservé(s), ${plan.removed.length} retiré(s), ${totalTokens} tokens (${EMBEDDING_MODEL}, ${EMBEDDING_DIMENSION} dimensions).`,
  );
} catch (error) {
  console.log(`· Vecteurs : calcul impossible (${error.message}), fichiers laissés tels quels.`);
}
