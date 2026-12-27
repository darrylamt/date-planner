import { useMemo, type ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Text } from "../Text";
import { Button } from "../Button";
import { PressScale } from "../motion";
import { Bone, Skeleton } from "../Skeleton";
import { FilmPoster } from "./FilmPoster";
import { GUTTER, space } from "../../theme";
import { FilteredList } from "../filters/FilteredList";
import { narrow, type Picked } from "../../lib/filters";
import { filmFacets, filmKey, type FilmAt } from "../../lib/listFacets";
import { foldIncludes } from "../../lib/fold";
import { dayName, runtime, shortTime, useFilms, type Film, type FilmShowing } from "../../lib/films";

/** A film, and the showings of it that pass the filters. */
interface Shown {
  film: Film;
  at: FilmShowing[];
}

/**
 * Everything showing at the cinema, as posters two across, each opening its
 * film (app/film/[slug].tsx). The most shown first, which is what a cinema
 * expects people to come for; narrowed by a word, by cinema and by day, and
 * in the filters by time of day, genre and language.
 *
 * Under each poster, the times on the day they picked, or the next one.
 */
export function MoviesOn({
  top,
  bottom,
  query,
  onQuery,
  hint,
  label,
  picked,
  onPick,
}: {
  top: ReactNode;
  bottom: number;
  query: string;
  onQuery: (q: string) => void;
  hint: string;
  label: string;
  picked: Picked;
  onPick: (p: Picked) => void;
}) {
  const { on, failed, retry } = useFilms();
  const day = picked.day?.[0] ?? null;
  const cinema = picked.cinema?.[0] ?? null;
  const { width } = useWindowDimensions();
  const across = width >= 700 ? 4 : 2;
  const poster = Math.floor((width - GUTTER * 2 - space.md * (across - 1)) / across);

  const facets = useMemo(() => filmFacets(on?.cinemas ?? []), [on]);
  // Every showing of every film the words find; a day, a cinema or a time is true of a showing, not of a film.
  const matched = useMemo<FilmAt[]>(() => {
    const words = query.trim().split(/\s+/).filter(Boolean);
    return (on?.films ?? [])
      .filter((film) => words.every((w) => foldIncludes([film.title, film.language, ...film.genres].filter(Boolean).join(" "), w)))
      .flatMap((film) => film.showings.map((at) => ({ film, at })));
  }, [on, query]);
  const shown = useMemo(() => {
    const by = new Map<string, Shown>();
    for (const x of narrow(matched, facets, picked)) {
      const cur = by.get(x.film.slug);
      if (cur) cur.at.push(x.at);
      else by.set(x.film.slug, { film: x.film, at: [x.at] });
    }
    return [...by.values()];
  }, [matched, facets, picked]);
  const rows = useMemo(() => {
    const out: Shown[][] = [];
    for (let i = 0; i < shown.length; i += across) out.push(shown.slice(i, i + across));
    return out;
  }, [shown, across]);

  /** "7 PM, 9:40 PM" on the day picked, else "Today, 7 PM"; which cinema, when it is only at one of them. */
  const when = (at: FilmShowing[]) => {
    const one = new Set(at.map((s) => s.cinema));
    const where = !cinema && one.size === 1 ? on?.cinemas.find((x) => x.id === at[0].cinema)?.name : null;
    if (!day) return [`${dayName(at[0].date)}, ${shortTime(at[0].time)}`, where].filter(Boolean).join(" · ");
    const times = [...new Set(at.map((s) => s.time))].sort();
    const line = `${times.slice(0, 3).map(shortTime).join(", ")}${times.length > 3 ? ` and ${times.length - 3} more` : ""}`;
    return where ? `${line} · ${where}` : line;
  };

  const waiting = !on ? (
    failed ? (
      <View style={{ paddingHorizontal: GUTTER, marginTop: space.xl, gap: space.md }}>
        <Text variant="title3">We couldn't load what's showing</Text>
        <Text variant="body" tone="secondary">
          Check your connection and try again.
        </Text>
        <Button title="Try again" onPress={retry} />
      </View>
    ) : (
      <Skeleton style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md, paddingHorizontal: GUTTER, marginTop: space.sm }}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ width: poster, gap: space.sm, marginBottom: space.sm }}>
            <Bone h={Math.round(poster * 1.5)} r={16} />
            <Bone w="80%" h={16} />
            <Bone w="55%" h={12} />
          </View>
        ))}
      </Skeleton>
    )
  ) : on.films.length ? undefined : (
    <Text variant="body" tone="secondary" style={{ paddingHorizontal: GUTTER, marginTop: space.lg }}>
      Nothing is listed at the cinema right now. New films go up every Friday.
    </Text>
  );

  return (
    <FilteredList
      key="films"
      top={top}
      bottom={bottom}
      query={query}
      onQuery={onQuery}
      hint={hint}
      label={label}
      items={matched}
      ready={on !== null}
      facets={facets}
      quick="day"
      lead={{ keys: ["cinema"], any: "Both cinemas", title: "Which cinema?", icon: "film" }}
      picked={picked}
      onPick={onPick}
      unit={filmKey}
      found={`${shown.length} ${shown.length === 1 ? "film" : "films"}`}
      onClear={() => onPick({})}
      rows={rows}
      rowKey={(r) => r[0].film.slug}
      renderRow={(r) => (
        <View style={{ flexDirection: "row", gap: space.md, paddingHorizontal: GUTTER, paddingTop: space.sm, paddingBottom: space.md }}>
          {r.map(({ film, at }) => (
            <PressScale
              key={film.slug}
              to={0.97}
              accessibilityRole="button"
              accessibilityLabel={`${film.title}. ${when(at)}`}
              onPress={() => router.push(`/film/${film.slug}`)}
              style={{ width: poster, gap: space.sm }}
            >
              <FilmPoster uri={film.poster} title={film.title} width={poster} />
              <View style={{ gap: 2 }}>
                <Text variant="headline" numberOfLines={2}>
                  {film.title}
                </Text>
                <Text variant="footnote" tone="secondary" numberOfLines={1}>
                  {[film.genres[0], runtime(film.mins)].filter(Boolean).join(" · ")}
                </Text>
                <Text variant="footnote" tone="tint" weight="600" numberOfLines={2}>
                  {when(at)}
                </Text>
              </View>
            </PressScale>
          ))}
        </View>
      )}
      empty={waiting}
      foot={
        <Text variant="footnote" tone="tertiary" style={{ paddingHorizontal: GUTTER, marginTop: space.md }}>
          Showtimes from Silverbird, which can change them.
        </Text>
      }
    />
  );
}
