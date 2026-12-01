import { describe, expect, it, vi } from "vitest";
import { EMBEDDING_DIMENSION, EMBEDDING_MODEL } from "@bpmap/shared";
import { consumeDailyQuota } from "@/lib/ia/budget";
import {
  DEFAULT_DAILY_QUESTION_QUOTA,
  MAX_DAILY_QUESTION_QUOTA,
  QUESTION_MAX_LENGTH,
  dailyQuestionQuota,
  searchKeys,
} from "@/lib/ia/config";
import {
  completeIndex,
  planIndex,
  serializeEmbeddingIndex,
  serializeSimilarityIndex,
  similaritiesFor,
} from "@/lib/ia/indexing";
import { checkQuestion } from "@/lib/ia/question";
import { decodeVector, encodeVector } from "@/lib/ia/vector-codec";
import { embedTexts } from "@/lib/ia/voyage";
import { FIXTURE_FESTIVALS, fakeEmbed, fixtureIndex } from "./ia-fixtures";

describe("checkQuestion", () => {
  it("nettoie les espaces et les caractères de contrôle", () => {
    expect(checkQuestion("  techno\n\tà  Lyon\u0000 ")).toEqual({
      ok: true,
      question: "techno à Lyon",
    });
  });

  it("refuse ce qui n'est pas une chaîne, trop court ou trop long", () => {
    expect(checkQuestion(undefined).ok).toBe(false);
    expect(checkQuestion(42).ok).toBe(false);
    expect(checkQuestion(["techno"]).ok).toBe(false);
    expect(checkQuestion("  a ").ok).toBe(false);
    expect(checkQuestion("a".repeat(QUESTION_MAX_LENGTH)).ok).toBe(true);
    expect(checkQuestion("a".repeat(QUESTION_MAX_LENGTH + 1)).ok).toBe(false);
    expect(checkQuestion("a ".repeat(QUESTION_MAX_LENGTH * 4)).ok).toBe(false);
  });
});

describe("searchKeys", () => {
  it("exige les deux clés", () => {
    expect(searchKeys({})).toBeNull();
    expect(searchKeys({ VOYAGE_API_KEY: "v" })).toBeNull();
    expect(searchKeys({ ANTHROPIC_API_KEY: "a" })).toBeNull();
    expect(searchKeys({ VOYAGE_API_KEY: "  ", ANTHROPIC_API_KEY: "a" })).toBeNull();
    expect(searchKeys({ VOYAGE_API_KEY: " v ", ANTHROPIC_API_KEY: "a" })).toEqual({
      voyageApiKey: "v",
      anthropicApiKey: "a",
    });
  });
});

describe("dailyQuestionQuota", () => {
  it("retombe sur le plafond par défaut et borne la valeur configurée", () => {
    expect(dailyQuestionQuota({})).toBe(DEFAULT_DAILY_QUESTION_QUOTA);
    expect(dailyQuestionQuota({ RECHERCHE_QUOTA_JOUR: "abc" })).toBe(DEFAULT_DAILY_QUESTION_QUOTA);
    expect(dailyQuestionQuota({ RECHERCHE_QUOTA_JOUR: "-5" })).toBe(DEFAULT_DAILY_QUESTION_QUOTA);
    expect(dailyQuestionQuota({ RECHERCHE_QUOTA_JOUR: "50" })).toBe(50);
    expect(dailyQuestionQuota({ RECHERCHE_QUOTA_JOUR: "0" })).toBe(0);
    expect(dailyQuestionQuota({ RECHERCHE_QUOTA_JOUR: "999999999" })).toBe(MAX_DAILY_QUESTION_QUOTA);
  });
});

describe("consumeDailyQuota", () => {
  it("autorise tant que le compteur du jour avance", async () => {
    const query = vi.fn(async () => ({ rows: [{ questions: 1 }] }));
    expect(await consumeDailyQuota({ query }, 200)).toBe("allowed");
    expect(query).toHaveBeenCalledWith(expect.stringContaining("ai_usage.questions < $1"), [200]);
  });

  it("refuse quand le plafond est atteint ou nul", async () => {
    const query = vi.fn(async () => ({ rows: [] }));
    expect(await consumeDailyQuota({ query }, 200)).toBe("exhausted");
    expect(await consumeDailyQuota({ query }, 0)).toBe("exhausted");
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("échoue fermé sans base ou sur erreur de base", async () => {
    expect(await consumeDailyQuota(null, 200)).toBe("unavailable");
    const query = vi.fn(async () => {
      throw new Error("base injoignable");
    });
    expect(await consumeDailyQuota({ query }, 200)).toBe("unavailable");
  });
});

describe("vector-codec", () => {
  it("restitue un vecteur après encodage", () => {
    const decoded = decodeVector(encodeVector([0.25, -1.5, 3]));
    expect([...decoded]).toEqual([0.25, -1.5, 3]);
  });
});

describe("planIndex", () => {
  const index = fixtureIndex();

  it("ne recalcule rien quand le catalogue n'a pas changé", () => {
    const plan = planIndex(FIXTURE_FESTIVALS, index, EMBEDDING_MODEL, EMBEDDING_DIMENSION);
    expect(plan.pending).toEqual([]);
    expect(plan.removed).toEqual([]);
    expect(Object.keys(plan.kept)).toHaveLength(FIXTURE_FESTIVALS.length);
  });

  it("recalcule le seul événement modifié et retire l'événement disparu", () => {
    const changed = FIXTURE_FESTIVALS.slice(1).map((festival, i) =>
      i === 0 ? { ...festival, genres: ["techno"] } : festival,
    );
    const plan = planIndex(changed, index, EMBEDDING_MODEL, EMBEDDING_DIMENSION);
    expect(plan.pending.map((item) => item.id)).toEqual([changed[0].id]);
    expect(plan.removed).toEqual([FIXTURE_FESTIVALS[0].id]);
  });

  it("recalcule tout quand le modèle ou la dimension change", () => {
    const plan = planIndex(FIXTURE_FESTIVALS, index, "autre-modele", EMBEDDING_DIMENSION);
    expect(plan.pending).toHaveLength(FIXTURE_FESTIVALS.length);
    expect(plan.kept).toEqual({});
  });

  it("assemble un index trié, sérialisable et relisible", () => {
    const plan = planIndex(FIXTURE_FESTIVALS, { ...index, entries: {} }, EMBEDDING_MODEL, EMBEDDING_DIMENSION);
    const built = completeIndex(
      plan,
      plan.pending.map((item) => fakeEmbed(item.text)),
      EMBEDDING_MODEL,
      EMBEDDING_DIMENSION,
    );
    const ids = Object.keys(built.entries);
    expect(ids).toEqual([...ids].sort());
    expect(JSON.parse(serializeEmbeddingIndex(built))).toEqual(built);

    const similarities = similaritiesFor(built);
    expect(similarities.ids).toHaveLength(FIXTURE_FESTIVALS.length);
    expect(JSON.parse(serializeSimilarityIndex(similarities))).toEqual(similarities);
    expect(JSON.parse(serializeSimilarityIndex({ ids: [], scores: [] }))).toEqual({ ids: [], scores: [] });
    expect(
      JSON.parse(serializeEmbeddingIndex({ model: "m", dimension: 2, entries: {} })),
    ).toEqual({ model: "m", dimension: 2, entries: {} });
  });
});

describe("embedTexts", () => {
  const base = { inputType: "query" as const, model: "voyage-4-lite", dimension: 2, apiKey: "cle-test" };

  function respond(status: number, payload: unknown) {
    return vi.fn(async () => new Response(JSON.stringify(payload), { status })) as unknown as typeof fetch;
  }

  it("envoie la requête attendue et remet les vecteurs dans l'ordre", async () => {
    const fetchImpl = respond(200, {
      data: [
        { index: 1, embedding: [0, 1] },
        { index: 0, embedding: [1, 0] },
      ],
      usage: { total_tokens: 9 },
    });
    const result = await embedTexts({ ...base, texts: ["a", "b"], fetchImpl });
    expect(result).toEqual({ vectors: [[1, 0], [0, 1]], totalTokens: 9 });

    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.voyageai.com/v1/embeddings");
    expect(init.headers.Authorization).toBe("Bearer cle-test");
    expect(JSON.parse(init.body)).toEqual({
      input: ["a", "b"],
      model: "voyage-4-lite",
      input_type: "query",
      output_dimension: 2,
      truncation: true,
    });
  });

  it("n'appelle pas le service sans texte", async () => {
    const fetchImpl = respond(200, {});
    expect(await embedTexts({ ...base, texts: [], fetchImpl })).toEqual({ vectors: [], totalTokens: 0 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("lève une erreur sur un statut d'échec ou une réponse incomplète", async () => {
    await expect(embedTexts({ ...base, texts: ["a"], fetchImpl: respond(401, {}) })).rejects.toThrow("Voyage 401");
    await expect(
      embedTexts({ ...base, texts: ["a", "b"], fetchImpl: respond(200, { data: [{ index: 0, embedding: [1, 0] }] }) }),
    ).rejects.toThrow("vecteur manquant");
    await expect(
      embedTexts({ ...base, texts: ["a"], fetchImpl: respond(200, { data: [{ index: 0, embedding: [1] }] }) }),
    ).rejects.toThrow("réponse inattendue");
  });
});
