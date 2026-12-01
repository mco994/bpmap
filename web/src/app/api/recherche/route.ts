import Anthropic from "@anthropic-ai/sdk";
import { getAllFestivals } from "@bpmap/shared";
import { EMBEDDINGS } from "@bpmap/shared/vectors";
import { getPool } from "@/lib/db";
import { enforceRateLimit } from "@/lib/rate-limit";
import { consumeDailyQuota } from "@/lib/ia/budget";
import { ANSWER_TIMEOUT_MS, dailyQuestionQuota, searchKeys } from "@/lib/ia/config";
import { checkQuestion } from "@/lib/ia/question";
import { answerQuestion, hasVectors, questionEmbedder } from "@/lib/ia/search";

export const dynamic = "force-dynamic";

const UNAVAILABLE = "La recherche en langage naturel est indisponible pour le moment.";
const QUOTA_REACHED =
  "La recherche a atteint sa limite pour aujourd'hui. Elle sera de nouveau disponible demain.";
const NO_STORE = { "Cache-Control": "no-store" };

function unavailable() {
  return Response.json({ error: UNAVAILABLE }, { status: 503, headers: NO_STORE });
}

export async function POST(request: Request) {
  const keys = searchKeys();
  if (!keys || !hasVectors(EMBEDDINGS)) return unavailable();

  const limited = await enforceRateLimit("api-recherche", request, { failClosed: true });
  if (limited) return limited;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const checked = checkQuestion((body as { question?: unknown } | null)?.question);
  if (!checked.ok) {
    return Response.json({ error: checked.error }, { status: 400 });
  }

  const quota = await consumeDailyQuota(getPool(), dailyQuestionQuota());
  if (quota === "unavailable") return unavailable();
  if (quota === "exhausted") {
    return Response.json({ error: QUOTA_REACHED }, { status: 429, headers: NO_STORE });
  }

  try {
    const result = await answerQuestion(checked.question, {
      festivals: getAllFestivals(),
      index: EMBEDDINGS,
      now: new Date(),
      embedQuestion: questionEmbedder(keys.voyageApiKey),
      client: new Anthropic({
        apiKey: keys.anthropicApiKey,
        timeout: ANSWER_TIMEOUT_MS,
        maxRetries: 1,
      }),
    });
    return Response.json(result, { headers: NO_STORE });
  } catch {
    console.warn("[recherche] recherche vectorielle indisponible");
    return unavailable();
  }
}
