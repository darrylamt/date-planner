import { memo, useMemo, type ReactNode } from "react";
import { FlatList, PixelRatio, Pressable, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import type { SymbolViewProps } from "expo-symbols";
import { Symbol } from "../Symbol";
import { Body, Display } from "../look";
import { PressScale } from "../motion";
import { FairyLights } from "../season/Christmas";
import { GUTTER } from "../../theme";
import { useLook } from "../../lib/appearance";
import { setBillSource } from "../../lib/bill";
import { keepFace } from "../../lib/data";
import { eventPrice } from "../../lib/events";
import { filmsNow, onNow, type HomeCard, type HomeDo, type HomeFeatured, type HomeFilm } from "../../lib/homeFeed";
import { dayOf } from "../../lib/homePlan";
import { wordSize } from "../../lib/nameFit";
import { useSeason } from "../../lib/season";
import { smallPicture } from "../../lib/smallPicture";

/*
 * What is under the photo on Home (1 Jan 2027): pictures first, and as few
 * words as say what a thing is, what it costs and where. An event's page and
 * a film's end on the same shelves (happening/).
 */

const GAP = 12;
/** A poster, in points, and the smallest version of it that is sharp on this phone. */
const POSTER = { width: 150, height: 188 };
const FILM = { width: 124, height: 184 };
const sharp = PixelRatio.get() >= 3;
const posterSize = sharp ? 640 : 384;
const photoSize = sharp ? 1080 : 828;

export function Shelf({ title, all, edge = GUTTER, children }: { title: string; all?: string; /** Either side of it. */ edge?: number; children: ReactNode }) {
  return (
    <View style={{ marginTop: 30 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", paddingHorizontal: edge, marginBottom: 13 }}>
        <Display size={23} weight="700" numberOfLines={1} style={{ flexShrink: 1, lineHeight: 30 }}>
          {title}
        </Display>
        {all ? (
          <Pressable accessibilityRole="link" accessibilityLabel={`${title}, see all`} hitSlop={12} onPress={() => router.push(all as never)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
            <Body size={14} weight="600" tone="secondary">
              See all
            </Body>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/* ── what is on ───────────────────────────────────────────────────────── */

/** A night nobody made a poster for: its name is the poster, in one of the look's colours. */
function TypePoster({ title, turn }: { title: string; turn: number }) {
  const look = useLook();
  const { fontScale } = useWindowDimensions();
  const [fill, ink] = [
    [look.primary, look.onPrimary],
    [look.third, look.onThird],
    [look.second, look.onSecond],
  ][turn % 3];
  return (
    <View style={{ flex: 1, backgroundColor: fill, padding: 14, justifyContent: "flex-end" }}>
      <Display size={wordSize(title, look.id, (POSTER.width - 28) / Math.min(1.25, Math.max(1, fontScale)), 23)} weight="800" color={ink} numberOfLines={5}>
        {title}
      </Display>
    </View>
  );
}

/** As much of an event as its card shows. */
export type PosterCard = Pick<HomeCard, "id" | "title" | "price" | "place" | "poster" | "photo"> & { /** On the corner of the picture: when it is. */ tab: string | null };

/** A row of them. */
export function Posters({ cards, edge = GUTTER }: { cards: PosterCard[]; edge?: number }) {
  return (
    <FlatList
      horizontal
      data={cards}
      keyExtractor={(c) => c.id}
      renderItem={({ item, index }) => <Poster c={item} turn={index} />}
      scrollsToTop={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: edge }}
      initialNumToRender={3}
      windowSize={5}
    />
  );
}

const Poster = memo(function Poster({ c, turn }: { c: PosterCard; turn: number }) {
  const look = useLook();
  const line = [eventPrice(c.price), c.place].filter(Boolean).join(" · ");
  const picture = c.poster ?? c.photo;
  return (
    <PressScale
      to={0.97}
      accessibilityRole="button"
      accessibilityLabel={[c.title, c.tab, eventPrice(c.price), c.place].filter(Boolean).join(", ")}
      onPress={() => router.push(`/event/${c.id}`)}
      style={{ width: POSTER.width }}
    >
      <View style={{ height: POSTER.height, borderRadius: 20, overflow: "hidden", backgroundColor: look.colors.backgroundElement }}>
        {picture ? (
          <Image source={{ uri: smallPicture(picture, posterSize) }} style={{ flex: 1 }} contentFit="cover" transition={180} recyclingKey={c.id} />
        ) : (
          <TypePoster title={c.title} turn={turn} />
        )}
        {c.tab ? (
          <View style={{ position: "absolute", left: 9, top: 9, backgroundColor: "#FFFFFF", borderRadius: 13, paddingHorizontal: 9, paddingVertical: 3 }}>
            <Body size={12.5} weight="700" color="#0B0B0F">
              {c.tab}
            </Body>
          </View>
        ) : null}
      </View>
      <Body size={14.5} weight="600" numberOfLines={1} style={{ marginTop: 8 }}>
        {c.title}
      </Body>
      {line ? (
        <Body size={13} weight="500" tone="secondary" numberOfLines={1}>
          {line}
        </Body>
      ) : null}
    </PressScale>
  );
});

export const WhatsOn = memo(function WhatsOn({ on, minute }: { on: HomeCard[]; minute: number }) {
  // Worked out again as the minutes pass, so a night that is over does not stay up.
  const shelf = useMemo(() => onNow(on, new Date(minute)), [on, minute]);
  if (!shelf) return null;
  return (
    <Shelf title={shelf.title} all="/events">
      <Posters cards={shelf.cards} />
    </Shelf>
  );
});

/* ── for a night already under way ────────────────────────────────────── */

function Tile({ icon, title, fill, ink, onPress }: { icon: SymbolViewProps["name"]; title: string; fill: string; ink: string; onPress: () => void }) {
  return (
    <View style={{ flex: 1 }}>
      <PressScale
        to={0.97}
        accessibilityRole="button"
        accessibilityLabel={title.replace("\n", " ")}
        onPress={onPress}
        style={{ height: 128, borderRadius: 28, padding: 18, justifyContent: "space-between", backgroundColor: fill }}
      >
        <Symbol name={icon} size={23} color={ink} />
        <Display size={22} weight="700" color={ink}>
          {title}
        </Display>
      </PressScale>
    </View>
  );
}

export const Tiles = memo(function Tiles() {
  const look = useLook();
  return (
    <View style={{ flexDirection: "row", gap: GAP, paddingHorizontal: GUTTER, marginTop: 30 }}>
      <Tile icon="paperplane.fill" title={"Where\nnext?"} fill={look.second} ink={look.onSecond} onPress={() => router.push("/where-next")} />
      <Tile
        icon="dice.fill"
        title={"Who\npays?"}
        fill={look.third}
        ink={look.onThird}
        onPress={() => {
          setBillSource(null);
          router.push("/who-pays");
        }}
      />
    </View>
  );
});

/* ── at the cinema ────────────────────────────────────────────────────── */

export const Films = memo(function Films({ films, minute }: { films: HomeFilm[]; minute: number }) {
  // Accra keeps GMT all year: the cinemas' clock, wherever the phone is.
  const on = useMemo(() => filmsNow(films, new Date(minute).toISOString().slice(0, 16).replace("T", " ")), [films, minute]);
  if (!on.length) return null;
  return (
    <Shelf title="At the cinema" all="/events?type=movies">
      <FilmPosters films={on} />
    </Shelf>
  );
});

export function FilmPosters({ films, edge = GUTTER }: { films: Pick<HomeFilm, "slug" | "title" | "poster">[]; edge?: number }) {
  const look = useLook();
  return (
    <FlatList
      horizontal
      data={films}
      keyExtractor={(f) => f.slug}
      scrollsToTop={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: GAP, paddingHorizontal: edge }}
      initialNumToRender={3}
      windowSize={5}
      renderItem={({ item: f, index }) => (
        <PressScale to={0.97} accessibilityRole="button" accessibilityLabel={f.title} onPress={() => router.push(`/film/${f.slug}`)} style={{ width: FILM.width }}>
          <View style={{ height: FILM.height, borderRadius: 18, overflow: "hidden", backgroundColor: look.colors.backgroundElement }}>
            {f.poster ? <Image source={{ uri: smallPicture(f.poster, 384) }} style={{ flex: 1 }} contentFit="cover" transition={180} recyclingKey={f.slug} /> : <TypePoster title={f.title} turn={index} />}
          </View>
          <Body size={14} weight="600" numberOfLines={2} style={{ marginTop: 8, lineHeight: 18 }}>
            {f.title}
          </Body>
        </PressScale>
      )}
    />
  );
}

/* ── the week's places ────────────────────────────────────────────────── */

const FADE = ["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0.1)", "rgba(0, 0, 0, 0.8)"] as const;

export const Featured = memo(function Featured({ places, minute }: { places: HomeFeatured[]; minute: number }) {
  const look = useLook();
  const { width } = useWindowDimensions();
  const christmas = useSeason().season === "christmas";
  const today = dayOf(new Date(minute));
  // A phone still holding last week's answer does not go on showing last week's places.
  const on = useMemo(() => places.filter((p) => p.until >= today), [places, today]);
  if (!on.length) return null;
  const w = Math.min(290, Math.round(width * 0.7));
  return (
    <Shelf title="Featured this week">
      <FlatList
        horizontal
        data={on}
        keyExtractor={(p) => p.id}
        scrollsToTop={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: GAP, paddingHorizontal: GUTTER }}
        initialNumToRender={2}
        windowSize={5}
        snapToInterval={w + GAP}
        decelerationRate="fast"
        renderItem={({ item: p, index }) => (
          <PressScale
            to={0.98}
            accessibilityRole="button"
            accessibilityLabel={[p.name, p.area, p.paid ? "Promoted" : null].filter(Boolean).join(", ")}
            // The place's own page, never Instagram: a card that sends somebody to another app is one they do not come back from.
            onPress={() => {
              if (!p.event) keepFace({ id: p.venue, name: p.name, type: null, area: p.area, city: null, image_url: p.image });
              router.push(p.event ? `/event/${p.event}` : `/venue/${p.venue}`);
            }}
            style={{ width: w, height: Math.round(w * 1.14), borderRadius: 28, overflow: "hidden", backgroundColor: look.second }}
          >
            {p.image ? <Image source={{ uri: smallPicture(p.image, photoSize) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={200} recyclingKey={p.id} /> : null}
            {christmas ? <FairyLights width={w} index={index} photo={!!p.image} /> : null}
            <LinearGradient colors={FADE} locations={[0.3, 0.48, 1]} style={{ flex: 1, padding: 18, justifyContent: "flex-end", gap: 3 }}>
              <Display size={27} weight="800" color="#FFFFFF" numberOfLines={2}>
                {p.name}
              </Display>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Body size={14} weight="600" color="rgba(255, 255, 255, 0.9)" numberOfLines={2} style={{ flexShrink: 1, lineHeight: 18 }}>
                  {p.headline?.trim() || p.area || ""}
                </Body>
                {/* Said every time, and not something the admin can switch off: a place we like and a place that paid are different claims. */}
                {p.paid ? (
                  <View style={{ backgroundColor: "rgba(255, 255, 255, 0.92)", borderRadius: 8, paddingHorizontal: 7, paddingVertical: 1 }}>
                    <Body size={11} weight="700" color="#0B0B0F">
                      Promoted
                    </Body>
                  </View>
                ) : null}
              </View>
            </LinearGradient>
          </PressScale>
        )}
      />
    </Shelf>
  );
});

/* ── things to do ─────────────────────────────────────────────────────── */

function Do({ d, width, height, big }: { d: HomeDo; width: number; height: number; big?: boolean }) {
  return (
    <PressScale
      to={0.97}
      accessibilityRole="button"
      accessibilityLabel={[d.title, eventPrice(d.price), d.place].filter(Boolean).join(", ")}
      onPress={() => router.push(`/event/${d.id}`)}
      style={{ width, height, borderRadius: 22, overflow: "hidden", backgroundColor: "#2A2620" }}
    >
      <Image source={{ uri: smallPicture(d.image, big ? 640 : 384) }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" transition={180} recyclingKey={d.id} />
      <LinearGradient colors={["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0.78)"]} locations={[0.34, 1]} style={{ flex: 1, paddingHorizontal: big ? 16 : 12, paddingBottom: big ? 14 : 10, justifyContent: "flex-end" }}>
        {big ? (
          <Display size={22} weight="700" color="#FFFFFF" numberOfLines={2}>
            {d.title}
          </Display>
        ) : (
          <Body size={14} weight="600" color="#FFFFFF" numberOfLines={2} style={{ lineHeight: 17 }}>
            {d.title}
          </Body>
        )}
        {big && d.price != null ? (
          <Body size={14} weight="600" color="rgba(255, 255, 255, 0.88)">
            {eventPrice(d.price)}
          </Body>
        ) : null}
      </LinearGradient>
    </PressScale>
  );
}

export const ThingsToDo = memo(function ThingsToDo({ todo }: { todo: HomeDo[] }) {
  const { width } = useWindowDimensions();
  if (todo.length < 3) return null;
  const gap = 8;
  const inner = width - GUTTER * 2;
  const small = Math.round((inner - gap) * 0.36);
  const each = 116;
  const [a, b, c] = todo;
  return (
    <Shelf title="Things to do" all="/events?type=activities">
      <View style={{ flexDirection: "row", gap, paddingHorizontal: GUTTER }}>
        <Do d={a} width={inner - gap - small} height={each * 2 + gap} big />
        <View style={{ gap }}>
          <Do d={b} width={small} height={each} />
          <Do d={c} width={small} height={each} />
        </View>
      </View>
    </Shelf>
  );
});

/** When nothing could be read and nothing was kept: the ways in all the same. */
export function WaysIn() {
  const look = useLook();
  return (
    <View style={{ paddingHorizontal: GUTTER, marginTop: 24 }}>
      {(
        [
          ["What's on", "/events"],
          ["At the cinema", "/events?type=movies"],
          ["Things to do", "/events?type=activities"],
        ] as const
      ).map(([label, href], i) => (
        <Pressable
          key={href}
          accessibilityRole="link"
          onPress={() => router.push(href)}
          style={({ pressed }) => ({ height: 62, flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderTopWidth: i ? 1 : 0, borderTopColor: look.tileEdge, opacity: pressed ? 0.6 : 1 })}
        >
          <Display size={21} weight="700">
            {label}
          </Display>
          <Symbol name="arrow.right" size={16} weight="bold" color={look.colors.accent} />
        </Pressable>
      ))}
    </View>
  );
}

/** While the first answer ever is on its way: the shape of it, still. */
export function ShelvesComing() {
  const look = useLook();
  return (
    <View style={{ marginTop: 30, paddingHorizontal: GUTTER }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ width: 130, height: 22, borderRadius: 8, backgroundColor: look.colors.skeleton, marginBottom: 14 }} />
      <View style={{ flexDirection: "row", gap: GAP, overflow: "hidden" }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ width: POSTER.width, height: POSTER.height, borderRadius: 20, backgroundColor: look.colors.skeleton }} />
        ))}
      </View>
    </View>
  );
}
