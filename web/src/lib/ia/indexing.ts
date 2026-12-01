import {
  buildSimilarityIndex,
  embeddingText,
  textHash,
  type EmbeddingEntry,
  type EmbeddingIndex,
  type Festival,
  type SimilarityIndex,
} from "@bpmap/shared";
import { decodeVector, encodeVector } from "./vector-codec";

export interface PendingEmbedding {
  id: string;
  text: string;
  hash: string;
}

export interface IndexPlan {
  kept: Record<string, EmbeddingEntry>;
  pending: PendingEmbedding[];
  removed: string[];
}

export function planIndex(
  festivals: Festival[],
  previous: EmbeddingIndex,
  model: string,
  dimension: number,
): IndexPlan {
  const reusable = previous.model === model && previous.dimension === dimension;
  const kept: Record<string, EmbeddingEntry> = {};
  const pending: PendingEmbedding[] = [];
  const ids = new Set<string>();

  for (const festival of festivals) {
    ids.add(festival.id);
    const text = embeddingText(festival);
    const hash = textHash(text);
    const existing = reusable ? previous.entries[festival.id] : undefined;
    if (existing && existing.hash === hash) kept[festival.id] = existing;
    else pending.push({ id: festival.id, text, hash });
  }

  const removed = Object.keys(previous.entries).filter((id) => !ids.has(id));
  return { kept, pending, removed };
}

export function completeIndex(
  plan: IndexPlan,
  vectors: number[][],
  model: string,
  dimension: number,
): EmbeddingIndex {
  const entries: Record<string, EmbeddingEntry> = { ...plan.kept };
  plan.pending.forEach((item, i) => {
    entries[item.id] = { hash: item.hash, vector: encodeVector(vectors[i]) };
  });
  const sorted = Object.fromEntries(
    Object.entries(entries).sort(([a], [b]) => a.localeCompare(b)),
  );
  return { model, dimension, entries: sorted };
}

export function similaritiesFor(index: EmbeddingIndex): SimilarityIndex {
  const vectors = new Map<string, Float32Array>();
  for (const [id, entry] of Object.entries(index.entries)) {
    vectors.set(id, decodeVector(entry.vector));
  }
  return buildSimilarityIndex(vectors);
}

export function serializeEmbeddingIndex(index: EmbeddingIndex): string {
  const lines = Object.entries(index.entries).map(
    ([id, entry]) => `    ${JSON.stringify(id)}: ${JSON.stringify(entry)}`,
  );
  const body = lines.length > 0 ? `{\n${lines.join(",\n")}\n  }` : "{}";
  return `{\n  "model": ${JSON.stringify(index.model)},\n  "dimension": ${index.dimension},\n  "entries": ${body}\n}\n`;
}

export function serializeSimilarityIndex(index: SimilarityIndex): string {
  const ids = index.ids.map((id) => `    ${JSON.stringify(id)}`);
  const rows = index.scores.map((row) => `    ${JSON.stringify(row)}`);
  const list = (items: string[]) => (items.length > 0 ? `[\n${items.join(",\n")}\n  ]` : "[]");
  return `{\n  "ids": ${list(ids)},\n  "scores": ${list(rows)}\n}\n`;
}
