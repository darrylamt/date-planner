import { useMemo, useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Text } from "../Text";
import { Button } from "../Button";
import { PressScale } from "../motion";
import { Bone, Skeleton } from "../Skeleton";
import { FilmPoster } from "./FilmPoster";
import { GUTTER, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { useLook } from "../../lib/appearance";
import { foldIncludes } from "../../lib/fold";
import { dayName, runtime, shortTime, useFilms, type FilmShowing } from "../../lib/films";

/**
 * Everything showing at the cinema, as posters two across, each opening its
 * film (app/film/[slug].tsx). The most shown first, which is what a cinema
 * expects people to come for; narrowed by day, by cinema and by a word.
 *
 * Under each poster, the times on the day they picked, or the next one.
 */
export function MoviesOn({ query }: { query: string }) {
  const { on, failed, retry } = useFilms();
  const [day, setDay] = useState<string | null>(null);
  const [cinema, setCinema] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const across = width >= 700 ? 4 : 2;
  const poster = Math.floor((width - GUTTER * 2 - space.md * (across - 1)) / across);

  const days = useMemo(() => [...new Set((on?.films ?? []).flatMap((f) => f.showings.map((s) => s.date)))].sort(), [on]);
  const shown = useMemo(() => {
    const words = query.trim().split(/\s+/).filter(Boolean);
    return (on?.films ?? [])
      .map((film) => ({ film, at: film.showings.filter((s) => (!day || s.date === day) && (!cinema || s.cinema === cinema)) }))
      .filter(({ film, at }) => at.length && words.every((w) => foldIncludes([film.title, film.language, ...film.genres].filter(Boolean).join(" "), w)));
  }, [on, day, cinema, query]);

  if (!on && failed) {
    return (
      <View style={{ paddingHorizontal: GUTTER, marginTop: space.xl, gap: space.md }}>
        <Text variant="title3">We couldn't load what's showing</Text>
        <Text variant="body" tone="secondary">
          Check your connection and try again.
        </Text>
        <Button title="Try again" onPress={retry} />
      </View>
    );
  }
  if (!on) {
    return (
      <Skeleton style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md, paddingHorizontal: GUTTER, marginTop: space.lg }}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={{ width: poster, gap: space.sm, marginBottom: space.sm }}>
            <Bone h={Math.round(poster * 1.5)} r={16} />
            <Bone w="80%" h={16} />
            <Bone w="55%" h={12} />
          </View>
        ))}
      </Skeleton>
    );
  }

  /** "7 PM, 9:40 PM" on the day picked, else "Today, 7 PM"; which cinema, when it is only at one of them. */
  const when = (at: FilmShowing[]) => {
    const one = new Set(at.map((s) => s.cinema));
    const where = !cinema && one.size === 1 ? on.cinemas.find((x) => x.id === at[0].cinema)?.name : null;
    if (!day) return [`${dayName(at[0].date)}, ${shortTime(at[0].time)}`, where].filter(Boolean).join(" · ");
    const times = [...new Set(at.map((s) => s.time))].sort();
    const line = `${times.slice(0, 3).map(shortTime).join(", ")}${times.length > 3 ? ` and ${times.length - 3} more` : ""}`;
    return where ? `${line} · ${where}` : line;
  };

  return (
    <>
      <Chips
        items={[{ id: null, label: "Any day" }, ...days.map((d) => ({ id: d, label: dayName(d) }))]}
        value={day}
        onPick={setDay}
      />
      {on.cinemas.length > 1 ? (
        <Chips
          small
          items={[{ id: null, label: on.cinemas.length === 2 ? "Both cinemas" : "Every cinema" }, ...on.cinemas.map((x) => ({ id: x.id, label: x.name }))]}
          value={cinema}
          onPick={setCinema}
        />
      ) : null}

      {shown.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: space.lg, paddingHorizontal: GUTTER, marginTop: space.lg }}>
          {shown.map(({ film, at }) => (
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
      ) : (
        <Text variant="body" tone="secondary" style={{ paddingHorizontal: GUTTER, marginTop: space.lg }}>
          {query.trim() || day || cinema ? "Nothing matches that. Try other words, or another day." : "Nothing is listed at the cinema right now. New films go up every Friday."}
        </Text>
      )}
      {shown.length ? (
        <Text variant="footnote" tone="tertiary" style={{ paddingHorizontal: GUTTER, marginTop: space.xl }}>
          Showtimes from Silverbird, which can change them.
        </Text>
      ) : null}
    </>
  );
}

/** One row of choices, one at a time, the first being all of them. */
function Chips({ items, value, onPick, small }: { items: { id: string | null; label: string }[]; value: string | null; onPick: (id: string | null) => void; small?: boolean }) {
  const c = useTheme();
  const look = useLook();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: GUTTER, gap: space.sm, paddingTop: small ? space.sm : space.md }}>
      {items.map((x) => {
        const mine = x.id === value;
        return (
          <Pressable
            key={x.id ?? "all"}
            accessibilityRole="button"
            accessibilityState={{ selected: mine }}
            onPress={() => onPick(mine ? null : x.id)}
            style={{
              paddingHorizontal: space.md,
              height: small ? 32 : 36,
              borderRadius: 18,
              justifyContent: "center",
              backgroundColor: mine ? c.accent : small ? "transparent" : c.backgroundElement,
              borderWidth: small ? 1 : 0,
              borderColor: mine ? c.accent : look.tileEdge,
            }}
          >
            <Text variant={small ? "footnote" : "subheadline"} weight="600" style={{ color: mine ? c.background : c.text }}>
              {x.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
