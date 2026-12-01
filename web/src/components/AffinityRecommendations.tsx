"use client";

import { useMemo } from "react";
import { effectiveStatus, rankByAffinity, type Festival } from "@bpmap/shared";
import FestivalGridCard from "@/components/FestivalGridCard";
import { RECOMMENDATION_LIMIT } from "@/lib/ia/config";
import { useSimilarityIndex } from "@/lib/similarity-client";

export default function AffinityRecommendations({
  festivals,
  favorites,
  now,
}: {
  festivals: Festival[];
  favorites: ReadonlySet<string>;
  now: Date | null;
}) {
  const index = useSimilarityIndex();

  const recommended = useMemo(() => {
    if (!index || !now) return [];
    const byId = new Map(festivals.map((festival) => [festival.id, festival]));
    return rankByAffinity(index, favorites, index.ids.length)
      .flatMap(({ id, score }) => {
        const festival = byId.get(id);
        if (!festival) return [];
        const status = effectiveStatus(festival, now);
        return status === "passed" || status === "cancelled" ? [] : [{ festival, score }];
      })
      .slice(0, RECOMMENDATION_LIMIT);
  }, [index, festivals, favorites, now]);

  if (recommended.length === 0) return null;

  return (
    <section className="mt-12" aria-labelledby="recommandes">
      <h2 id="recommandes" className="text-xl font-semibold tracking-tight">
        Recommandés d&apos;après vos suivis
      </h2>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Classés par affinité&nbsp;: plus le score est élevé, plus l&apos;événement ressemble à
        ceux que vous suivez.
      </p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {recommended.map(({ festival, score }) => (
          <li key={festival.id}>
            <FestivalGridCard festival={festival} now={now} badge={`Affinité ${score} %`} />
          </li>
        ))}
      </ul>
    </section>
  );
}
