import {
  EMBEDDING_DIMENSION,
  EMBEDDING_MODEL,
  embeddingText,
  textHash,
  type EmbeddingIndex,
  type Festival,
} from "@bpmap/shared";
import { encodeVector } from "@/lib/ia/vector-codec";
import type { MessagesClient } from "@/lib/ia/answer";

export const FIXTURE_NOW = new Date("2026-06-01T10:00:00Z");

const STOPWORDS = new Set([
  "les",
  "des",
  "une",
  "pres",
  "dans",
  "pour",
  "avec",
  "and",
  "cet",
  "cette",
  "musique",
  "electronique",
  "dates",
  "genres",
  "saison",
]);

function event(overrides: Partial<Festival> & Pick<Festival, "id" | "name">): Festival {
  return {
    slug: overrides.id,
    description: "",
    startDate: null,
    endDate: null,
    lat: 46,
    lng: 2,
    city: "Paris",
    region: "Île-de-France",
    organizer: null,
    capacity: null,
    genres: ["electro"],
    priceDay: null,
    priceFull: null,
    currency: "EUR",
    ticketUrl: null,
    officialUrl: null,
    status: "confirmed",
    ...overrides,
  };
}

export const FIXTURE_FESTIVALS: Festival[] = [
  event({
    id: "berges-sonores",
    name: "Berges Sonores",
    city: "Lyon",
    region: "Auvergne-Rhône-Alpes",
    startDate: "2026-07-11",
    endDate: "2026-07-11",
    genres: ["techno"],
    eventType: "open-air",
  }),
  event({
    id: "seine-house-club",
    name: "Seine House Club",
    startDate: "2026-09-05",
    endDate: "2026-09-06",
    genres: ["house", "disco"],
    eventType: "festival",
  }),
  event({
    id: "calanques-trance",
    name: "Calanques Trance",
    city: "Marseille",
    region: "Provence-Alpes-Côte d'Azur",
    startDate: "2026-08-14",
    endDate: "2026-08-16",
    genres: ["trance", "psytrance"],
    eventType: "festival",
  }),
  event({
    id: "nuit-dure",
    name: "Nuit Dure",
    city: "Lyon",
    region: "Auvergne-Rhône-Alpes",
    startDate: "2026-12-05",
    endDate: "2026-12-05",
    genres: ["hard-techno"],
    eventType: "festival",
  }),
  event({
    id: "garonne-open-air",
    name: "Garonne Open Air",
    city: "Bordeaux",
    region: "Nouvelle-Aquitaine",
    startDate: "2026-07-25",
    endDate: "2026-07-25",
    genres: ["house"],
    eventType: "open-air",
  }),
  event({
    id: "breizh-bass",
    name: "Breizh Bass",
    city: "Rennes",
    region: "Bretagne",
    startDate: "2026-10-17",
    endDate: "2026-10-18",
    genres: ["drum-n-bass"],
    eventType: "festival",
  }),
  event({
    id: "canal-open-air",
    name: "Canal Open Air",
    startDate: "2026-10-03",
    endDate: "2026-10-03",
    genres: ["electro"],
    eventType: "open-air",
  }),
  event({
    id: "vieux-port-electro",
    name: "Vieux Port Electro",
    city: "Marseille",
    region: "Provence-Alpes-Côte d'Azur",
    startDate: "2026-11-12",
    endDate: "2026-11-12",
    genres: ["electro"],
  }),
  event({
    id: "nord-festival",
    name: "Nord Festival",
    city: "Lille",
    region: "Hauts-de-France",
    startDate: "2026-12-05",
    endDate: "2026-12-06",
    genres: ["techno", "house"],
    eventType: "festival",
  }),
  event({
    id: "berges-sonores-2025",
    name: "Berges Sonores 2025",
    city: "Lyon",
    region: "Auvergne-Rhône-Alpes",
    startDate: "2025-07-12",
    endDate: "2025-07-12",
    genres: ["techno"],
    eventType: "open-air",
  }),
  event({
    id: "promenade-techno",
    name: "Promenade Techno",
    city: "Lyon",
    region: "Auvergne-Rhône-Alpes",
    startDate: "2026-07-18",
    endDate: "2026-07-18",
    genres: ["techno"],
    eventType: "open-air",
    status: "cancelled",
  }),
];

function tokens(text: string): string[] {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function bucket(token: string): number {
  let hash = 2166136261;
  for (let i = 0; i < token.length; i += 1) {
    hash = Math.imul(hash ^ token.charCodeAt(i), 16777619) >>> 0;
  }
  return hash % EMBEDDING_DIMENSION;
}

export function fakeEmbed(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSION).fill(0);
  for (const token of new Set(tokens(text))) vector[bucket(token)] += 1;
  return vector;
}

export function fixtureIndex(festivals: Festival[] = FIXTURE_FESTIVALS): EmbeddingIndex {
  const entries = Object.fromEntries(
    festivals.map((festival) => {
      const text = embeddingText(festival);
      return [festival.id, { hash: textHash(text), vector: encodeVector(fakeEmbed(text)) }];
    }),
  );
  return { model: EMBEDDING_MODEL, dimension: EMBEDDING_DIMENSION, entries };
}

export async function fakeEmbedQuestion(question: string) {
  return { vectors: [fakeEmbed(question)], totalTokens: 12 };
}

export interface FakeReply {
  stop_reason?: string;
  text: string;
}

export function fakeClient(reply: FakeReply | (() => never)) {
  const calls: unknown[] = [];
  const client = {
    messages: {
      create: async (params: unknown) => {
        calls.push(params);
        if (typeof reply === "function") return reply();
        return {
          stop_reason: reply.stop_reason ?? "end_turn",
          content: [
            { type: "thinking", thinking: "" },
            { type: "text", text: reply.text },
          ],
          usage: { input_tokens: 900, output_tokens: 120 },
        };
      },
    },
  } as unknown as MessagesClient;
  return { client, calls };
}
