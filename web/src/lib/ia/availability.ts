import { EMBEDDINGS, SIMILARITIES } from "@bpmap/shared/vectors";
import { searchKeys } from "./config";
import { hasVectors } from "./search";

export function isSearchEnabled(): boolean {
  return searchKeys() !== null && hasVectors(EMBEDDINGS);
}

export function hasSimilarities(): boolean {
  return SIMILARITIES.ids.length > 1;
}
