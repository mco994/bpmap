import { describe, expect, it } from "vitest";
import {
  affinityScore,
  buildSimilarityIndex,
  cosineSimilarity,
  describeDates,
  embeddingText,
  pairScore,
  rankByAffinity,
  similarTo,
  textHash,
} from "../embeddings";
import { makeFestival } from "./fixtures";

const vectors = new Map<string, number[]>([
  ["a", [1, 0, 0]],
  ["b", [0.9, 0.1, 0]],
  ["c", [0, 1, 0]],
  ["d", [0.1, 0.9, 0.1]],
]);

describe("embeddingText", () => {
  it("décrit le lieu, la période, les genres et la programmation en français", () => {
    const text = embeddingText(
      makeFestival({
        name: "Berges Sonores",
        eventType: "open-air",
        lineup: ["Artiste Un", "Artiste Deux"],
      }),
    );
    expect(text).toContain("Berges Sonores.");
    expect(text).toContain("Open air en plein air");
    expect(text).toContain("à Lyon, Auvergne-Rhône-Alpes");
    expect(text).toContain("du 10 juillet 2026 au 12 juillet 2026, en juillet, saison été");
    expect(text).toContain("Genres : Techno.");
    expect(text).toContain("Artistes : Artiste Un, Artiste Deux.");
    expect(text).toContain("Tarif à partir de 40 €.");
  });

  it("reste lisible sans dates ni programmation", () => {
    const text = embeddingText(
      makeFestival({ startDate: null, endDate: null, priceDay: null, priceFull: null }),
    );
    expect(text).toContain("Dates à confirmer.");
    expect(text).not.toContain("Artistes");
    expect(text).not.toContain("Tarif");
  });

  it("nomme un jour unique sans intervalle", () => {
    expect(
      describeDates(makeFestival({ startDate: "2026-12-05", endDate: "2026-12-05" })),
    ).toBe("Dates : le 5 décembre 2026, en décembre, saison hiver.");
  });
});

describe("textHash", () => {
  it("est stable et change avec le texte", () => {
    expect(textHash("techno à Lyon")).toBe(textHash("techno à Lyon"));
    expect(textHash("techno à Lyon")).not.toBe(textHash("techno à Lyos"));
    expect(textHash("")).toHaveLength(16);
  });
});

describe("cosineSimilarity", () => {
  it("vaut 1 pour deux vecteurs colinéaires et 0 pour deux vecteurs orthogonaux", () => {
    expect(cosineSimilarity([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 6);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
  });

  it("renvoie 0 sur des entrées inutilisables", () => {
    expect(cosineSimilarity([], [])).toBe(0);
    expect(cosineSimilarity([1, 2], [1, 2, 3])).toBe(0);
    expect(cosineSimilarity([0, 0], [1, 1])).toBe(0);
  });
});

describe("buildSimilarityIndex", () => {
  const index = buildSimilarityIndex(vectors);

  it("produit une matrice symétrique d'entiers de 0 à 100", () => {
    expect(index.ids).toEqual(["a", "b", "c", "d"]);
    for (let i = 0; i < index.ids.length; i += 1) {
      expect(index.scores[i][i]).toBe(100);
      for (let j = 0; j < index.ids.length; j += 1) {
        expect(Number.isInteger(index.scores[i][j])).toBe(true);
        expect(index.scores[i][j]).toBeGreaterThanOrEqual(0);
        expect(index.scores[i][j]).toBeLessThanOrEqual(100);
        expect(index.scores[i][j]).toBe(index.scores[j][i]);
      }
    }
  });

  it("étale les scores entre la paire la plus éloignée et la plus proche", () => {
    expect(pairScore(index, "a", "c")).toBe(0);
    expect(pairScore(index, "a", "b")).toBe(100);
    expect(pairScore(index, "a", "inconnu")).toBeNull();
  });

  it("reste vide sans vecteur", () => {
    expect(buildSimilarityIndex(new Map())).toEqual({ ids: [], scores: [] });
  });
});

describe("similarTo", () => {
  const index = buildSimilarityIndex(vectors);

  it("classe les voisins du plus proche au plus éloigné, sans l'événement lui-même", () => {
    const neighbours = similarTo(index, "a", 3);
    expect(neighbours.map((n) => n.id)).toEqual(["b", "d", "c"]);
    expect(similarTo(index, "c", 1)[0].id).toBe("d");
  });

  it("renvoie une liste vide pour un événement inconnu", () => {
    expect(similarTo(index, "inconnu", 3)).toEqual([]);
  });
});

describe("affinityScore", () => {
  const index = buildSimilarityIndex(vectors);

  it("est élevé quand l'événement ressemble aux suivis, faible sinon", () => {
    const close = affinityScore(index, "b", ["a"]);
    const far = affinityScore(index, "c", ["a"]);
    expect(close).toBe(100);
    expect(far).toBe(0);
  });

  it("ignore l'événement lui-même et les suivis inconnus", () => {
    expect(affinityScore(index, "a", ["a"])).toBeNull();
    expect(affinityScore(index, "a", ["disparu"])).toBeNull();
    expect(affinityScore(index, "a", [])).toBeNull();
  });

  it("fait la moyenne des suivis les plus proches", () => {
    const score = affinityScore(index, "d", ["a", "c"]);
    const expected = Math.round(
      ((pairScore(index, "d", "a") ?? 0) + (pairScore(index, "d", "c") ?? 0)) / 2,
    );
    expect(score).toBe(expected);
  });
});

describe("rankByAffinity", () => {
  const index = buildSimilarityIndex(vectors);

  it("recommande les événements non suivis, triés par affinité", () => {
    const ranked = rankByAffinity(index, ["a"], 10);
    expect(ranked.map((r) => r.id)).toEqual(["b", "d", "c"]);
    expect(ranked.every((r, i) => i === 0 || ranked[i - 1].score >= r.score)).toBe(true);
  });

  it("ne recommande rien sans suivi", () => {
    expect(rankByAffinity(index, [], 10)).toEqual([]);
  });
});
