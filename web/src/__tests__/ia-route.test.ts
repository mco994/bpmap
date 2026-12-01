import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_FESTIVALS, FIXTURE_NOW, fakeEmbed, fixtureIndex } from "./ia-fixtures";

const mocks = vi.hoisted(() => ({
  checkRateLimit: vi.fn(),
  query: vi.fn(),
  create: vi.fn(),
  pool: true,
  festivals: [] as unknown[],
  embeddings: { model: "", dimension: 0, entries: {} as Record<string, unknown> },
}));

vi.mock("@vercel/firewall", () => ({ checkRateLimit: mocks.checkRateLimit }));
vi.mock("@/lib/db", () => ({
  getPool: () => (mocks.pool ? { query: mocks.query } : null),
}));
vi.mock("@anthropic-ai/sdk", () => {
  class APIError extends Error {}
  class Anthropic {
    static APIError = APIError;
    messages = { create: mocks.create };
  }
  return { default: Anthropic };
});
vi.mock("@bpmap/shared/vectors", () => ({
  get EMBEDDINGS() {
    return mocks.embeddings;
  },
  SIMILARITIES: { ids: [], scores: [] },
}));
vi.mock("@bpmap/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@bpmap/shared")>();
  return { ...actual, getAllFestivals: () => mocks.festivals };
});

const { POST } = await import("@/app/api/recherche/route");

function ask(body: unknown, raw = false) {
  return POST(
    new Request("http://localhost/api/recherche", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: raw ? (body as string) : JSON.stringify(body),
    }),
  );
}

const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
  const { input } = JSON.parse(String(init?.body)) as { input: string[] };
  return new Response(
    JSON.stringify({
      data: input.map((text, index) => ({ index, embedding: fakeEmbed(text) })),
      usage: { total_tokens: 11 },
    }),
    { status: 200 },
  );
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FIXTURE_NOW);
  vi.stubEnv("VOYAGE_API_KEY", "cle-voyage-test");
  vi.stubEnv("ANTHROPIC_API_KEY", "cle-anthropic-test");
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  Object.assign(mocks.embeddings, fixtureIndex());
  mocks.pool = true;
  mocks.festivals = FIXTURE_FESTIVALS;
  mocks.checkRateLimit.mockResolvedValue({ rateLimited: false });
  mocks.query.mockResolvedValue({ rows: [{ questions: 1 }] });
  mocks.create.mockResolvedValue({
    stop_reason: "end_turn",
    content: [
      {
        type: "text",
        text: JSON.stringify({
          reponse: "Berges Sonores est un open air techno à Lyon en juillet.",
          evenements: [
            { numero: 1, raison: "Open air techno à Lyon le 11 juillet." },
            { numero: 42, raison: "Inventé." },
          ],
        }),
      },
    ],
    usage: { input_tokens: 800, output_tokens: 90 },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("POST /api/recherche", () => {
  it("répond avec un texte et les seuls événements fournis", async () => {
    const response = await ask({ question: "techno en plein air près de Lyon en juillet" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    const payload = await response.json();
    expect(payload.reponse).toContain("Berges Sonores");
    expect(payload.evenements).toHaveLength(1);
    expect(payload.evenements[0].festival.slug).toBe("berges-sonores");
    expect(FIXTURE_FESTIVALS.map((f) => f.slug)).toContain(payload.evenements[0].festival.slug);
    expect(mocks.checkRateLimit).toHaveBeenCalledWith("api-recherche", expect.anything());
  });

  it("se désactive sans clé, sans appeler aucun service", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const response = await ask({ question: "techno à Lyon" });
    expect(response.status).toBe(503);
    expect(mocks.checkRateLimit).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("se désactive tant que le catalogue n'est pas vectorisé", async () => {
    mocks.embeddings.entries = {};
    const response = await ask({ question: "techno à Lyon" });
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("applique la limite de débit avant tout appel payant", async () => {
    mocks.checkRateLimit.mockResolvedValueOnce({ rateLimited: true });
    const response = await ask({ question: "techno à Lyon" });
    expect(response.status).toBe(429);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("échoue fermé quand la règle de débit est introuvable", async () => {
    mocks.checkRateLimit.mockResolvedValueOnce({ rateLimited: false, error: "not-found" });
    const response = await ask({ question: "techno à Lyon" });
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("valide l'entrée avant de consommer le quota", async () => {
    expect((await ask("{", true)).status).toBe(400);
    expect((await ask({})).status).toBe(400);
    expect((await ask({ question: 12 })).status).toBe(400);
    expect((await ask({ question: "a" })).status).toBe(400);
    expect((await ask({ question: "a".repeat(201) })).status).toBe(400);
    expect((await ask(null)).status).toBe(400);
    expect(mocks.query).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("refuse quand le plafond du jour est atteint", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [] });
    const response = await ask({ question: "techno à Lyon" });
    expect(response.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("refuse sans base pour compter la dépense", async () => {
    mocks.pool = false;
    const response = await ask({ question: "techno à Lyon" });
    expect(response.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("répond 503 quand le service de vecteurs est en panne", async () => {
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 500 }));
    const response = await ask({ question: "techno à Lyon" });
    expect(response.status).toBe(503);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("renvoie les événements les plus proches quand la génération échoue", async () => {
    mocks.create.mockRejectedValueOnce(new Error("panne"));
    const response = await ask({ question: "techno en plein air près de Lyon en juillet" });
    expect(response.status).toBe(200);
    const payload = await response.json();
    expect(payload.reponse).toBeNull();
    expect(payload.evenements[0].festival.slug).toBe("berges-sonores");
  });
});
