import type { Festival } from "./types";
import {
  effectiveEventType,
  eventTypeLabel,
  genreLabel,
  priceFrom,
  sizeTierForCapacity,
  sizeTierLabel,
} from "./festivals";

export const EMBEDDING_MODEL = "voyage-4-lite";
export const EMBEDDING_DIMENSION = 512;
export const EMBEDDING_LINEUP_LIMIT = 20;
export const AFFINITY_NEIGHBOURS = 3;

export interface EmbeddingEntry {
  hash: string;
  vector: string;
}

export interface EmbeddingIndex {
  model: string;
  dimension: number;
  entries: Record<string, EmbeddingEntry>;
}

export interface SimilarityIndex {
  ids: string[];
  scores: number[][];
}

export interface ScoredId {
  id: string;
  score: number;
}

export const EMPTY_EMBEDDING_INDEX: EmbeddingIndex = {
  model: EMBEDDING_MODEL,
  dimension: EMBEDDING_DIMENSION,
  entries: {},
};

export const EMPTY_SIMILARITY_INDEX: SimilarityIndex = { ids: [], scores: [] };

const MONTHS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

const SEASONS = [
  "hiver",
  "hiver",
  "printemps",
  "printemps",
  "printemps",
  "été",
  "été",
  "été",
  "automne",
  "automne",
  "automne",
  "hiver",
];

function parseIsoDate(value: string | null): { day: number; month: number; year: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  if (!match) return null;
  const month = Number(match[2]) - 1;
  if (month < 0 || month > 11) return null;
  return { day: Number(match[3]), month, year: Number(match[1]) };
}

function frenchDate(value: string | null): string | null {
  const date = parseIsoDate(value);
  return date ? `${date.day} ${MONTHS[date.month]} ${date.year}` : null;
}

export function describeDates(festival: Festival): string {
  const start = parseIsoDate(festival.startDate);
  if (!start) return "Dates à confirmer.";
  const startLabel = frenchDate(festival.startDate);
  const endLabel = frenchDate(festival.endDate);
  const range =
    endLabel && endLabel !== startLabel ? `du ${startLabel} au ${endLabel}` : `le ${startLabel}`;
  return `Dates : ${range}, en ${MONTHS[start.month]}, saison ${SEASONS[start.month]}.`;
}

function describeType(festival: Festival): string {
  const type = effectiveEventType(festival);
  const label = eventTypeLabel(type);
  return type === "open-air" ? `${label} en plein air, en extérieur` : label;
}

export function embeddingText(festival: Festival): string {
  const tier = sizeTierForCapacity(festival.capacity);
  const from = priceFrom(festival);
  const lineup = (festival.lineup ?? []).slice(0, EMBEDDING_LINEUP_LIMIT);
  const parts = [
    `${festival.name}.`,
    `${describeType(festival)} de musique électronique à ${festival.city}, ${festival.region}.`,
    describeDates(festival),
    festival.genres.length > 0
      ? `Genres : ${festival.genres.map(genreLabel).join(", ")}.`
      : "",
    lineup.length > 0 ? `Artistes : ${lineup.join(", ")}.` : "",
    festival.description.trim(),
    tier ? `Taille : ${sizeTierLabel(tier)}.` : "",
    from === null ? "" : from === 0 ? "Entrée gratuite." : `Tarif à partir de ${from} €.`,
    festival.organizer ? `Organisateur : ${festival.organizer}.` : "",
  ];
  return parts.filter((part) => part.length > 0).join(" ");
}

export function textHash(text: string): string {
  let high = 0x811c9dc5;
  let low = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    high = Math.imul(high ^ code, 0x01000193) >>> 0;
    low = Math.imul(low ^ code, 0x85ebca6b) >>> 0;
  }
  return high.toString(16).padStart(8, "0") + low.toString(16).padStart(8, "0");
}

export function cosineSimilarity(a: ArrayLike<number>, b: ArrayLike<number>): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / Math.sqrt(normA * normB);
}

export function buildSimilarityIndex(
  vectors: ReadonlyMap<string, ArrayLike<number>>,
): SimilarityIndex {
  const ids = [...vectors.keys()].sort();
  const raw = ids.map((a) =>
    ids.map((b) => cosineSimilarity(vectors.get(a) ?? [], vectors.get(b) ?? [])),
  );

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < ids.length; i += 1) {
    for (let j = 0; j < ids.length; j += 1) {
      if (i === j) continue;
      min = Math.min(min, raw[i][j]);
      max = Math.max(max, raw[i][j]);
    }
  }
  const span = max - min;

  const scores = raw.map((row, i) =>
    row.map((value, j) => {
      if (i === j) return 100;
      if (!(span > 0)) return 0;
      return Math.round(((value - min) / span) * 100);
    }),
  );
  return { ids, scores };
}

export function pairScore(index: SimilarityIndex, a: string, b: string): number | null {
  const i = index.ids.indexOf(a);
  const j = index.ids.indexOf(b);
  if (i < 0 || j < 0) return null;
  return index.scores[i]?.[j] ?? null;
}

export function similarTo(index: SimilarityIndex, id: string, limit: number): ScoredId[] {
  const row = index.scores[index.ids.indexOf(id)];
  if (!row) return [];
  return index.ids
    .map((other, j) => ({ id: other, score: row[j] ?? 0 }))
    .filter((entry) => entry.id !== id)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, limit));
}

export function affinityScore(
  index: SimilarityIndex,
  id: string,
  favorites: Iterable<string>,
): number | null {
  const scores: number[] = [];
  for (const favorite of favorites) {
    if (favorite === id) continue;
    const score = pairScore(index, id, favorite);
    if (score !== null) scores.push(score);
  }
  if (scores.length === 0) return null;
  const nearest = scores.sort((a, b) => b - a).slice(0, AFFINITY_NEIGHBOURS);
  return Math.round(nearest.reduce((sum, value) => sum + value, 0) / nearest.length);
}

export function rankByAffinity(
  index: SimilarityIndex,
  favorites: Iterable<string>,
  limit: number,
): ScoredId[] {
  const followed = new Set(favorites);
  const ranked: ScoredId[] = [];
  for (const id of index.ids) {
    if (followed.has(id)) continue;
    const score = affinityScore(index, id, followed);
    if (score !== null) ranked.push({ id, score });
  }
  return ranked
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
    .slice(0, Math.max(0, limit));
}
