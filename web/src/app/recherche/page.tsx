import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AskBox from "@/components/AskBox";
import { isSearchEnabled } from "@/lib/ia/availability";

export const metadata: Metadata = {
  title: "Demander à BPMap",
  description:
    "Posez une question en langage naturel pour trouver un festival ou un open air de musique électronique en France.",
  alternates: { canonical: "/recherche" },
  robots: { index: false },
};

export const revalidate = 86400;

export default function RecherchePage() {
  if (!isSearchEnabled()) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-3xl font-bold tracking-tight text-balance">Demander à BPMap</h1>
      <p className="mt-2 text-zinc-600 dark:text-zinc-400">
        Décrivez ce que vous cherchez avec vos mots&nbsp;: un style, une ville, une période, en
        plein air ou non. BPMap retrouve les événements du catalogue les plus proches et vous
        répond en quelques phrases.
      </p>
      <AskBox />
    </div>
  );
}
