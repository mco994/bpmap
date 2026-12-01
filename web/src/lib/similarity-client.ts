"use client";

import { useEffect, useState } from "react";
import { EMPTY_SIMILARITY_INDEX, type SimilarityIndex } from "@bpmap/shared";

let pending: Promise<SimilarityIndex> | null = null;

function isSimilarityIndex(value: unknown): value is SimilarityIndex {
  if (!value || typeof value !== "object") return false;
  const { ids, scores } = value as { ids?: unknown; scores?: unknown };
  return Array.isArray(ids) && Array.isArray(scores) && ids.length === scores.length;
}

function loadSimilarityIndex(): Promise<SimilarityIndex> {
  pending ??= fetch("/api/affinites")
    .then((response) => (response.ok ? response.json() : EMPTY_SIMILARITY_INDEX))
    .then((payload: unknown) => (isSimilarityIndex(payload) ? payload : EMPTY_SIMILARITY_INDEX))
    .catch(() => EMPTY_SIMILARITY_INDEX);
  return pending;
}

export function useSimilarityIndex(): SimilarityIndex | null {
  const [index, setIndex] = useState<SimilarityIndex | null>(null);

  useEffect(() => {
    let active = true;
    void loadSimilarityIndex().then((loaded) => {
      if (active) setIndex(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  return index;
}
