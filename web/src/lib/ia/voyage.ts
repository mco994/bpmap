const VOYAGE_ENDPOINT = "https://api.voyageai.com/v1/embeddings";
const VOYAGE_TIMEOUT_MS = 15_000;

export type EmbeddingInputType = "query" | "document";

export interface EmbeddingRequest {
  texts: string[];
  inputType: EmbeddingInputType;
  model: string;
  dimension: number;
  apiKey: string;
  fetchImpl?: typeof fetch;
}

export interface EmbeddingResult {
  vectors: number[][];
  totalTokens: number;
}

interface VoyageResponse {
  data?: { embedding?: unknown; index?: unknown }[];
  usage?: { total_tokens?: unknown };
}

function isVector(value: unknown, dimension: number): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === dimension &&
    value.every((item) => typeof item === "number" && Number.isFinite(item))
  );
}

export async function embedTexts({
  texts,
  inputType,
  model,
  dimension,
  apiKey,
  fetchImpl = fetch,
}: EmbeddingRequest): Promise<EmbeddingResult> {
  if (texts.length === 0) return { vectors: [], totalTokens: 0 };

  const response = await fetchImpl(VOYAGE_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      input: texts,
      model,
      input_type: inputType,
      output_dimension: dimension,
      truncation: true,
    }),
    signal: AbortSignal.timeout(VOYAGE_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Voyage ${response.status}`);

  const payload = (await response.json()) as VoyageResponse;
  const rows = payload.data ?? [];
  const vectors: number[][] = new Array(texts.length);
  for (const row of rows) {
    if (typeof row.index !== "number" || !isVector(row.embedding, dimension)) {
      throw new Error("Voyage : réponse inattendue");
    }
    vectors[row.index] = row.embedding;
  }
  for (let i = 0; i < texts.length; i += 1) {
    if (!vectors[i]) throw new Error("Voyage : vecteur manquant");
  }

  const totalTokens =
    typeof payload.usage?.total_tokens === "number" ? payload.usage.total_tokens : 0;
  return { vectors, totalTokens };
}
