export const ANSWER_MODEL = "claude-haiku-5-5";
export const ANSWER_MAX_TOKENS = 700;
export const ANSWER_TIMEOUT_MS = 20_000;
export const QUESTION_MIN_LENGTH = 3;
export const QUESTION_MAX_LENGTH = 200;
export const RETRIEVAL_LIMIT = 8;
export const FALLBACK_RESULT_LIMIT = 4;
export const SIMILAR_EVENTS_LIMIT = 4;
export const RECOMMENDATION_LIMIT = 6;
export const DEFAULT_DAILY_QUESTION_QUOTA = 200;
export const MAX_DAILY_QUESTION_QUOTA = 5_000;

export interface SearchKeys {
  voyageApiKey: string;
  anthropicApiKey: string;
}

type Env = Record<string, string | undefined>;

export function searchKeys(env: Env = process.env): SearchKeys | null {
  const voyageApiKey = env.VOYAGE_API_KEY?.trim();
  const anthropicApiKey = env.ANTHROPIC_API_KEY?.trim();
  if (!voyageApiKey || !anthropicApiKey) return null;
  return { voyageApiKey, anthropicApiKey };
}

export function dailyQuestionQuota(env: Env = process.env): number {
  const parsed = Number.parseInt(env.RECHERCHE_QUOTA_JOUR ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_DAILY_QUESTION_QUOTA;
  return Math.min(parsed, MAX_DAILY_QUESTION_QUOTA);
}
