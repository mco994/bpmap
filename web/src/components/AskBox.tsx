"use client";

import { useId, useState, type FormEvent } from "react";
import type { Festival } from "@bpmap/shared";
import FestivalGridCard from "@/components/FestivalGridCard";
import Icon from "@/components/Icon";
import { QUESTION_MAX_LENGTH, QUESTION_MIN_LENGTH } from "@/lib/ia/config";

interface AskedEvent {
  festival: Festival;
  raison: string;
}

interface AskResult {
  reponse: string | null;
  evenements: AskedEvent[];
}

type AskState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "done"; question: string; result: AskResult; now: Date };

const EXAMPLES = [
  "Un open air techno à Paris cet automne",
  "Festival house dans le sud de la France",
  "De la trance ou de la psytrance en fin d'année",
];

const GENERIC_ERROR = "La recherche n'a pas abouti. Réessayez dans un instant.";

function isAskResult(value: unknown): value is AskResult {
  if (!value || typeof value !== "object") return false;
  const { reponse, evenements } = value as { reponse?: unknown; evenements?: unknown };
  return (reponse === null || typeof reponse === "string") && Array.isArray(evenements);
}

async function ask(question: string): Promise<AskResult> {
  const response = await fetch("/api/recherche", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (payload as { error?: unknown } | null)?.error;
    throw new Error(typeof message === "string" ? message : GENERIC_ERROR);
  }
  if (!isAskResult(payload)) throw new Error(GENERIC_ERROR);
  return payload;
}

export default function AskBox() {
  const inputId = useId();
  const [question, setQuestion] = useState("");
  const [state, setState] = useState<AskState>({ status: "idle" });

  const submit = async (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < QUESTION_MIN_LENGTH || state.status === "loading") return;
    setState({ status: "loading" });
    try {
      const result = await ask(trimmed);
      setState({ status: "done", question: trimmed, result, now: new Date() });
    } catch (error) {
      setState({
        status: "error",
        message: error instanceof Error ? error.message : GENERIC_ERROR,
      });
    }
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit(question);
  };

  const loading = state.status === "loading";

  return (
    <div>
      <form onSubmit={onSubmit} className="mt-6">
        <label htmlFor={inputId} className="block text-sm font-medium">
          Votre question
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id={inputId}
            type="text"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            maxLength={QUESTION_MAX_LENGTH}
            placeholder="Techno en plein air près de Lyon en juillet"
            autoComplete="off"
            enterKeyHint="search"
            className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-base shadow-sm focus-visible:border-fuchsia-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < QUESTION_MIN_LENGTH}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-fuchsia-600 px-5 py-2.5 font-semibold text-white shadow-sm transition-colors hover:bg-fuchsia-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600 dark:focus-visible:ring-offset-zinc-950 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-400"
          >
            <Icon name="search" size={18} />
            {loading ? "Recherche…" : "Demander"}
          </button>
        </div>
        <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400">
          {QUESTION_MAX_LENGTH} caractères maximum. La question est envoyée à un service
          d&apos;IA pour être traitée&nbsp;: n&apos;y mettez aucune information personnelle.
        </p>
      </form>

      <div className="mt-4">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">Exemples&nbsp;:</p>
        <ul className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <li key={example}>
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(example);
                  void submit(example);
                }}
                className="min-h-11 rounded-full border border-zinc-300 px-4 py-2 text-left text-sm text-zinc-700 transition-colors hover:border-fuchsia-400 hover:text-fuchsia-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500 disabled:opacity-60 dark:border-zinc-700 dark:text-zinc-200 dark:hover:border-fuchsia-600 dark:hover:text-fuchsia-200"
              >
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-8" aria-live="polite">
        {loading && (
          <p
            role="status"
            className="rounded-xl border border-dashed border-zinc-300 p-8 text-center text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
          >
            Recherche dans le catalogue…
          </p>
        )}

        {state.status === "error" && (
          <p
            role="alert"
            className="rounded-xl border border-dashed border-red-300 p-8 text-center text-red-700 dark:border-red-800 dark:text-red-400"
          >
            {state.message}
          </p>
        )}

        {state.status === "done" && (
          <section aria-labelledby="reponse-titre">
            <h2 id="reponse-titre" className="text-xl font-semibold tracking-tight">
              {state.result.reponse ? "Réponse" : "Événements les plus proches"}
            </h2>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
              Pour «&nbsp;{state.question}&nbsp;»
            </p>

            {state.result.reponse && (
              <p className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 text-base leading-relaxed text-zinc-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100">
                {state.result.reponse}
              </p>
            )}

            {state.result.evenements.length > 0 ? (
              <ul className="mt-4 grid gap-4 sm:grid-cols-2">
                {state.result.evenements.map(({ festival, raison }) => (
                  <li key={festival.id} className="flex flex-col">
                    <FestivalGridCard festival={festival} now={state.now} />
                    {raison && (
                      <p className="mt-2 px-1 text-sm text-zinc-600 dark:text-zinc-400">
                        {raison}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              !state.result.reponse && (
                <p className="mt-4 text-zinc-600 dark:text-zinc-400">
                  Aucun événement du catalogue ne correspond à cette question.
                </p>
              )
            )}

            <p className="mt-6 text-xs text-zinc-600 dark:text-zinc-400">
              {state.result.reponse
                ? "Réponse rédigée par une IA à partir des seules fiches BPMap ci-dessus. Les dates, lieux et tarifs font foi sur chaque fiche."
                : "Résultats classés par proximité de sens avec votre question."}
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
