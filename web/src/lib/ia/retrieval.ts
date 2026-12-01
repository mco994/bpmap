import {
  cosineSimilarity,
  effectiveStatus,
  type EmbeddingIndex,
  type Festival,
} from "@bpmap/shared";
import { decodeVector } from "./vector-codec";

export interface RetrievedEvent {
  festival: Festival;
  score: number;
}

export function isSearchable(festival: Festival, now: Date): boolean {
  const status = effectiveStatus(festival, now);
  return status !== "passed" && status !== "cancelled";
}

export function decodeIndex(
  index: EmbeddingIndex,
  model: string,
  dimension: number,
): Map<string, Float32Array> {
  const vectors = new Map<string, Float32Array>();
  if (index.model !== model || index.dimension !== dimension) return vectors;
  for (const [id, entry] of Object.entries(index.entries)) {
    const vector = decodeVector(entry.vector);
    if (vector.length === dimension) vectors.set(id, vector);
  }
  return vectors;
}

export function retrieveEvents(
  queryVector: ArrayLike<number>,
  festivals: Festival[],
  vectors: ReadonlyMap<string, ArrayLike<number>>,
  now: Date,
  limit: number,
): RetrievedEvent[] {
  const scored: RetrievedEvent[] = [];
  for (const festival of festivals) {
    const vector = vectors.get(festival.id);
    if (!vector || !isSearchable(festival, now)) continue;
    scored.push({ festival, score: cosineSimilarity(queryVector, vector) });
  }
  return scored
    .sort((a, b) => b.score - a.score || a.festival.id.localeCompare(b.festival.id))
    .slice(0, Math.max(0, limit));
}
