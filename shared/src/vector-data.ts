import type { EmbeddingIndex, SimilarityIndex } from "./embeddings";
import embeddings from "./data/embeddings.json";
import similarities from "./data/similarities.json";

export const EMBEDDINGS = embeddings as unknown as EmbeddingIndex;
export const SIMILARITIES = similarities as unknown as SimilarityIndex;
