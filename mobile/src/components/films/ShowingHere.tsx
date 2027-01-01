import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { Text } from "../Text";
import { PressScale } from "../motion";
import { FilmPoster } from "./FilmPoster";
import { Display } from "../look";
import { EDGE } from "../venue/VenueTop";
import { space } from "../../theme";
import { dayName, shortTime, useFilms } from "../../lib/films";

/**
 * On a cinema's own page, what is showing there: a row of posters, each
 * opening its film. Nothing at all when it cannot be read, since the rest of
 * the page is still the cinema's.
 */
export function ShowingHere({ venueId }: { venueId: string }) {
  const { on } = useFilms();
  const cinema = on?.cinemas.find((x) => x.venue_id === venueId);
  const films = (on?.films ?? [])
    .map((film) => ({ film, next: film.showings.find((s) => s.cinema === cinema?.id) }))
    .filter((x) => x.next);
  if (!cinema || !films.length) return null;
  return (
    <View style={{ marginTop: 24, gap: space.md }}>
      <Display size={27} weight="800" style={{ lineHeight: 36, letterSpacing: -0.9, paddingHorizontal: EDGE }}>
        Showing now
      </Display>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: EDGE, gap: space.md }}>
        {films.map(({ film, next }) => (
          <PressScale
            key={film.slug}
            to={0.97}
            accessibilityRole="button"
            accessibilityLabel={`${film.title}, next ${dayName(next!.date)} at ${shortTime(next!.time)}`}
            onPress={() => router.push(`/film/${film.slug}`)}
            style={{ width: 128, gap: space.sm }}
          >
            <FilmPoster uri={film.poster} title={film.title} width={128} corner={14} />
            <View style={{ gap: 2 }}>
              <Text variant="subheadline" weight="600" numberOfLines={2}>
                {film.title}
              </Text>
              <Text variant="footnote" tone="secondary" numberOfLines={1}>
                {dayName(next!.date)}, {shortTime(next!.time)}
              </Text>
            </View>
          </PressScale>
        ))}
      </ScrollView>
    </View>
  );
}
