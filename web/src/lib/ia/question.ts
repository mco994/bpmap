import { QUESTION_MAX_LENGTH, QUESTION_MIN_LENGTH } from "./config";

const CONTROL_CHARS = new RegExp("[\\x00-\\x1f\\x7f]", "g");
const WHITESPACE_RUNS = new RegExp("\\s+", "g");

export type QuestionCheck =
  | { ok: true; question: string }
  | { ok: false; error: string };

export function checkQuestion(value: unknown): QuestionCheck {
  if (typeof value !== "string") {
    return { ok: false, error: "Question invalide." };
  }
  if (value.length > QUESTION_MAX_LENGTH * 4) {
    return { ok: false, error: `Question trop longue (${QUESTION_MAX_LENGTH} caractères maximum).` };
  }
  const question = value.replace(CONTROL_CHARS, " ").replace(WHITESPACE_RUNS, " ").trim();
  if (question.length < QUESTION_MIN_LENGTH) {
    return { ok: false, error: "Question trop courte." };
  }
  if (question.length > QUESTION_MAX_LENGTH) {
    return { ok: false, error: `Question trop longue (${QUESTION_MAX_LENGTH} caractères maximum).` };
  }
  return { ok: true, question };
}
