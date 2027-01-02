import { AroundStrip } from "../plan/AroundStrip";
import { FilmPoster } from "./FilmPoster";
import { dayName, shortTime, type Cinema, type Film, type FilmShowing } from "../../lib/films";

/**
 * The film a plan is being built round, above every question: which showing,
 * and a way to plan without it. Its day and its cinema are answers already,
 * so those questions are not asked while it is here (app/plan/new.tsx).
 */
export function FilmStrip({
  film,
  showing,
  cinema,
  gone,
  onRemove,
}: {
  /** Null until the films are read, or when it is off. */
  film: Film | null;
  showing: FilmShowing | null;
  cinema: Cinema | null;
  /** The films are read, and that showing is not among them any more. */
  gone: boolean;
  onRemove: () => void;
}) {
  const line = gone
    ? film
      ? "That showing has passed. We'll look for another one on your day."
      : "It isn't showing any more. Take it off to plan without it."
    : showing
      ? [dayName(showing.date), shortTime(showing.time), cinema?.name].filter(Boolean).join(" · ")
      : "At Silverbird";
  return (
    <AroundStrip
      picture={<FilmPoster uri={film?.poster ?? null} title={film?.title ?? "The film"} width={38} corner={8} />}
      name={film?.title ?? "The film you picked"}
      line={line}
      lines={2}
      without={film?.title ?? "the film"}
      onRemove={onRemove}
    />
  );
}
