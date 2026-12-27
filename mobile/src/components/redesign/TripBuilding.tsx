import { useMemo } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Symbol } from "../Symbol";
import { GUTTER } from "../../theme";
import { useLook } from "../../lib/appearance";
import { longDate } from "../../lib/format";
import type { TripPlace } from "../../lib/api";
import { Body, Display, LookScreen } from "../look";
import { forParty } from "./Questions";
import { stopColours } from "./stopColours";
import { BuildStatus, BuildingStop, TryMap, fits, useRoom, useTrying, type Option, type Pt } from "./Building";

const ACCRA = { lat: 5.6037, lng: -0.187 };

/** The two ends of the way on the panel, with room for their names, and where anything else between them falls. */
function fitWay(to: { lat: number; lng: number }, w: number, h: number): (p: { lat: number; lng: number }) => Pt {
  const mid = { lat: (ACCRA.lat + to.lat) / 2, lng: (ACCRA.lng + to.lng) / 2 };
  const scale = Math.min((w - 150) / Math.max(Math.abs(ACCRA.lng - to.lng), 0.2), (h - 116) / Math.max(Math.abs(ACCRA.lat - to.lat), 0.2));
  return (p) => ({ x: w / 2 + (p.lng - mid.lng) * scale, y: h / 2 - (p.lat - mid.lat) * scale });
}

/** Who goes there, as a row says it. */
const wayName = (r: TripPlace["routes"][number]) =>
  r.mode === "car" ? "By car" : r.mode === "bus" && !/bus/i.test(r.operator) ? `${r.operator} bus` : r.mode === "flight" ? `${r.operator} flight` : r.operator;

/**
 * A trip being built, in the same hands as a plan (PlanReveal.tsx, 27 Dec 2026): the map is the road from Accra with
 * something travelling it, and the rows go through the ways there and what there is to see, from the destination's own
 * page. The trip itself opens when it comes; it is laid out quite differently, so nothing here lands on it.
 */
export function TripBuilding({ place, places, arrive, nights, people }: { place: TripPlace | null; places: TripPlace[]; arrive: string; nights: number; people: number }) {
  const look = useLook();
  const insets = useSafeAreaInsets();
  const { width, height, letters } = useRoom();
  const mapH = Math.round(Math.min(260, Math.max(170, height * 0.31)));
  const tones = stopColours(look);

  const map = useMemo(() => {
    if (!place || place.lat == null || place.lng == null) return { targets: [] as (Pt | null)[], dots: [] as Pt[], from: { x: width / 2, y: mapH / 2 } };
    const on = fitWay({ lat: place.lat, lng: place.lng }, width, mapH);
    const dots = places
      .filter((p) => p.slug !== place.slug && p.lat != null && p.lng != null)
      .map((p) => on({ lat: p.lat!, lng: p.lng! }))
      .filter((p) => p.x > 16 && p.x < width - 16 && p.y > 16 && p.y < mapH - 12);
    const [start, end] = [on(ACCRA), on({ lat: place.lat, lng: place.lng })];
    return { targets: [start, end], dots, from: start };
  }, [place, places, width, mapH]);

  const days = Math.max(1, nights + 1);
  const rows = useMemo((): Option[][] => {
    const fit = Math.max(2, Math.floor((height - insets.top - mapH - 126 - (insets.bottom + 82) + 12) / 80));
    const ways = [...new Set((place?.routes ?? []).map(wayName))];
    const way: Option[] = [
      { id: "way", name: "The way there", sub: place ? `Accra to ${place.gatewayTown}` : "From Accra", at: null },
      ...ways.map((w): Option => ({ id: w, name: w, sub: `Accra to ${place!.gatewayTown}`, at: null })),
    ];
    const sights = place?.highlights ?? [];
    const each = Array.from({ length: Math.min(days, fit - 1) }, (_, d): Option[] => [
      { id: `day${d}`, name: "Somewhere to see", sub: place?.name ?? " ", at: null },
      ...sights.map((_s, k): Option => {
        const s = sights[(k + d) % sights.length];
        return { id: s, name: s, sub: place!.name, at: null };
      }),
    ]);
    return [way, ...each];
  }, [place, days, height, insets.top, insets.bottom, mapH]);
  const at = useTrying(rows, true);

  return (
    <LookScreen band="none">
      <View style={{ height: mapH + insets.top }}>
        <TryMap
          width={width}
          height={mapH}
          top={insets.top}
          dots={map.dots}
          from={map.from}
          targets={map.targets}
          tones={tones}
          names={place ? ["Accra", place.name] : undefined}
          running
        />
      </View>
      <View style={{ flex: 1, paddingHorizontal: GUTTER, paddingTop: 20, gap: 12, overflow: "hidden" }}>
        <View style={{ gap: 6 }}>
          <Body size={14} weight="600" tone="secondary">
            {`${longDate(arrive)} · ${nights === 1 ? "1 night" : `${nights} nights`} · ${forParty(people)}`}
          </Body>
          <Display size={32} weight="700">
            Putting your trip together
          </Display>
        </View>
        <View style={{ gap: 12 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {rows.map((r, i) => (
            <BuildingStop
              key={i}
              n={i}
              tone={tones[i % tones.length]}
              option={r[Math.min(at[i] ?? 0, r.length - 1)]}
              face={null}
              mark={
                i === 0 ? (
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: tones[0].bg, alignItems: "center", justifyContent: "center" }}>
                    <Symbol name="bus.fill" size={14} color={tones[0].fg} />
                  </View>
                ) : (
                  <Display size={18} weight="800">{`Day ${i}`}</Display>
                )
              }
            />
          ))}
        </View>
      </View>
      <View
        style={{
          paddingHorizontal: GUTTER,
          paddingTop: 12,
          paddingBottom: insets.bottom + 10,
          backgroundColor: look.colors.background,
          borderTopWidth: 1,
          borderTopColor: look.tileEdge,
        }}
      >
        <BuildStatus
          label="Building your trip"
          usual={5}
          done={false}
          steps={[
            { at: 0, say: fits(letters, ...(place ? [`Finding ways from Accra to ${place.gatewayTown}`] : []), "Finding ways to get there") },
            { at: 1.8, say: fits(letters, ...(place ? [`Looking for places to stay in ${place.name}`] : []), "Looking for places to stay") },
            { at: 3.6, say: "Planning each day" },
            { at: 6, say: "Adding it all up" },
          ]}
        />
      </View>
    </LookScreen>
  );
}
