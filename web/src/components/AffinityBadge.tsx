"use client";

import { affinityScore } from "@bpmap/shared";
import Icon from "@/components/Icon";
import { useFavorites } from "@/lib/favorites";
import { useSimilarityIndex } from "@/lib/similarity-client";

export default function AffinityBadge({ festivalId }: { festivalId: string }) {
  const favorites = useFavorites();
  const index = useSimilarityIndex();
  const score = index ? affinityScore(index, festivalId, favorites) : null;

  if (score === null) return null;

  return (
    <p className="mt-8 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl border border-fuchsia-200 bg-fuchsia-50 px-4 py-3 text-sm text-zinc-700 dark:border-fuchsia-900 dark:bg-fuchsia-950/40 dark:text-zinc-200">
      <Icon name="heart" size={16} filled className="text-fuchsia-600 dark:text-fuchsia-400" />
      <span>
        Affinité avec vos suivis&nbsp;:{" "}
        <strong className="font-semibold tabular-nums text-fuchsia-800 dark:text-fuchsia-200">
          {score}&nbsp;%
        </strong>
      </span>
      <span className="text-zinc-600 dark:text-zinc-400">
        d&apos;après la ressemblance avec les événements que vous suivez.
      </span>
    </p>
  );
}
