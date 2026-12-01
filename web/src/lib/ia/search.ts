import Anthropic from "@anthropic-ai/sdk";
import {
  EMBEDDING_DIMENSION,
  EMBEDDING_MODEL,
  type EmbeddingIndex,
  type Festival,
} from "@bpmap/shared";
import { generateAnswer, type CitedEvent, type MessagesClient } from "./answer";
import { FALLBACK_RESULT_LIMIT, RETRIEVAL_LIMIT } from "./config";
import { decodeIndex, retrieveEvents } from "./retrieval";
import { embedTexts, type EmbeddingResult } from "./voyage";

export interface SearchResult {
  reponse: string | null;
  evenements: CitedEvent[];
}

export interface SearchDependencies {
  festivals: Festival[];
  index: EmbeddingIndex;
  now: Date;
  embedQuestion: (question: string) => Promise<EmbeddingResult>;
  client: MessagesClient;
}

export function hasVectors(index: EmbeddingIndex): boolean {
  return decodeIndex(index, EMBEDDING_MODEL, EMBEDDING_DIMENSION).size > 0;
}

export function questionEmbedder(apiKey: string, fetchImpl: typeof fetch = fetch) {
  return (question: string) =>
    embedTexts({
      texts: [question],
      inputType: "query",
      model: EMBEDDING_MODEL,
      dimension: EMBEDDING_DIMENSION,
      apiKey,
      fetchImpl,
    });
}

function logUsage(embeddingTokens: number, inputTokens: number, outputTokens: number) {
  console.info(
    `[recherche] tokens embedding=${embeddingTokens} entree=${inputTokens} sortie=${outputTokens}`,
  );
}

export async function answerQuestion(
  question: string,
  { festivals, index, now, embedQuestion, client }: SearchDependencies,
): Promise<SearchResult> {
  const vectors = decodeIndex(index, EMBEDDING_MODEL, EMBEDDING_DIMENSION);
  const embedded = await embedQuestion(question);
  const retrieved = retrieveEvents(embedded.vectors[0], festivals, vectors, now, RETRIEVAL_LIMIT);
  const candidates = retrieved.map((entry) => entry.festival);
  const fallback: SearchResult = {
    reponse: null,
    evenements: candidates
      .slice(0, FALLBACK_RESULT_LIMIT)
      .map((festival) => ({ festival, raison: "" })),
  };
  if (candidates.length === 0) return fallback;

  try {
    const today = now.toISOString().slice(0, 10);
    const { answer, usage } = await generateAnswer(client, question, candidates, today);
    logUsage(embedded.totalTokens, usage?.inputTokens ?? 0, usage?.outputTokens ?? 0);
    return answer ?? fallback;
  } catch (error) {
    const label = error instanceof Anthropic.APIError ? `API ${error.status}` : "erreur";
    console.warn(`[recherche] génération indisponible (${label})`);
    return fallback;
  }
}
