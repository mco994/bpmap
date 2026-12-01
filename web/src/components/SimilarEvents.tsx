import { getAllFestivals, similarTo, type Festival } from "@bpmap/shared";
import { SIMILARITIES } from "@bpmap/shared/vectors";
import FestivalGridCard from "@/components/FestivalGridCard";
import { SIMILAR_EVENTS_LIMIT } from "@/lib/ia/config";
import { isSearchable } from "@/lib/ia/retrieval";

export default function SimilarEvents({ festival }: { festival: Festival }) {
  const now = new Date();
  const byId = new Map(getAllFestivals().map((f) => [f.id, f]));
  const neighbours = similarTo(SIMILARITIES, festival.id, SIMILARITIES.ids.length)
    .flatMap(({ id, score }) => {
      const other = byId.get(id);
      return other && isSearchable(other, now) ? [{ festival: other, score }] : [];
    })
    .slice(0, SIMILAR_EVENTS_LIMIT);

  if (neighbours.length === 0) return null;

  return (
    <section className="mt-10" aria-labelledby="evenements-proches">
      <h2 id="evenements-proches" className="text-lg font-semibold">
        Événements proches de celui-ci
      </h2>
      <p className="mt-0.5 text-sm text-zinc-600 dark:text-zinc-400">
        Proximité calculée sur le style, la programmation, le lieu et la période.
      </p>
      <ul className="mt-3 grid gap-4 sm:grid-cols-2">
        {neighbours.map(({ festival: other, score }) => (
          <li key={other.id}>
            <FestivalGridCard festival={other} now={now} badge={`Proximité ${score} %`} />
          </li>
        ))}
      </ul>
    </section>
  );
}
