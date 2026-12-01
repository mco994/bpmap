export interface QueryRunner {
  query: (text: string, values: unknown[]) => Promise<{ rows: unknown[] }>;
}

export type QuotaDecision = "allowed" | "exhausted" | "unavailable";

const CONSUME_ONE_QUESTION = `insert into ai_usage (day, questions) values (current_date, 1)
on conflict (day) do update set questions = ai_usage.questions + 1
where ai_usage.questions < $1
returning questions`;

export async function consumeDailyQuota(
  runner: QueryRunner | null,
  dailyLimit: number,
): Promise<QuotaDecision> {
  if (!runner) return "unavailable";
  if (dailyLimit <= 0) return "exhausted";
  try {
    const result = await runner.query(CONSUME_ONE_QUESTION, [dailyLimit]);
    return result.rows.length > 0 ? "allowed" : "exhausted";
  } catch {
    return "unavailable";
  }
}
