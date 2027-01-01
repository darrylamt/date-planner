import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown } from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { Symbol } from "../Symbol";
import { GUTTER } from "../../theme";
import { useLook } from "../../lib/appearance";
import { useReducedMotion } from "../motion";
import { longDate, time12 } from "../../lib/format";
import { fetchTries, rolesFor, type FilmPick, type Tries } from "../../lib/tries";
import type { Itinerary, ItineraryStop, PlanInputs, TransportHop } from "../../lib/types";
import { Body, Display, LookButton, LookScreen, RoundButton } from "../look";
import { forParty } from "./Questions";
import { Confetti } from "./Confetti";
import { RouteMap, pinSpots } from "./RouteMap";
import { stopColours } from "./stopColours";
import { BLOCK, BuildStatus, BuildingHop, BuildingStop, Ease, Rise, StopFace, TryMap, fits, layOut, useRoom, useTrying, type BuildStep, type Face, type Option, type Pt } from "./Building";

const MAP_H = 260;

/** "5:30 PM" as the blocks write it. */
const small = (t: string) => t.replace(/\s?(AM|PM)$/i, (m) => m.trim().toLowerCase());

/** What a stop's block says. */
function faceOf(s: ItineraryStop): Face {
  // A film leads with its own name, the cinema under it; an event's name keeps its capitals ("Dune: part three", 26 Dec).
  const film = Boolean(s.event?.id?.startsWith("movie:"));
  const label = s.event || !s.label ? s.label : s.label.charAt(0) + s.label.slice(1).toLowerCase();
  return {
    time: small(s.arrival_time),
    name: (film ? s.event?.title : null) ?? s.name,
    sub: (film ? [s.name] : [label, s.area]).filter(Boolean).join(" · "),
    cost: s.est_cost_ghs > 0 ? `GHS ${Math.round(s.est_cost_ghs).toLocaleString()}` : null,
  };
}

const hopSays = (hop: TransportHop, driving?: boolean) => `${hop.mins} min${driving ? " drive" : ` ride · about GHS ${Math.round(hop.cost_ghs)}`}`;

/* ── What is said while it is built ───────────────────────────────────── */

const minutesOf = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

function headingFor(i: PlanInputs): string {
  if (i.occasion === "business_meeting") return "Putting your meeting together";
  return minutesOf(i.startTime) < 16 * 60 ? "Putting your day together" : "Putting your night together";
}

/** Where they asked for, under a row and in a sentence. */
function whereSaid(i: PlanInputs): { short: string; long: string } {
  const city = i.city || "Accra";
  if (i.near) return { short: "Near you", long: "near you" };
  if (i.surpriseMe || !i.areaNames.length) return { short: city, long: `across ${city}` };
  const [one, two] = i.areaNames;
  const both = i.areaNames.length === 2 && one.length + two.length < 20;
  return { short: i.areaNames.slice(0, 2).join(", "), long: `in ${i.areaNames.length === 1 ? one : both ? `${one} and ${two}` : `${one} and nearby`}` };
}

/** "tonight", "this evening", "on Saturday evening", and a shorter way to say it. */
function whenSaid(i: PlanInputs): [string, string] {
  const h = Number(i.startTime.slice(0, 2));
  const part = h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";
  const now = new Date();
  const today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  if (i.date === today) return part === "night" ? ["tonight", "tonight"] : [`this ${part}`, "today"];
  const day = `on ${new Date(`${i.date}T12:00:00`).toLocaleDateString("en-GB", { weekday: "long" })}`;
  return [`${day} ${part}`, day];
}

/**
 * What the server does, in the order it does it, at about the second it usually does (27 Dec 2026: the stops are chosen
 * by about ten). Each in the longest words that fit the line.
 */
function stepsSaid(i: PlanInputs, total: number | null, letters: number): BuildStep[] {
  const where = whereSaid(i).long;
  const things = i.eventNight ? "events" : "places";
  const looking = total && total > 4 ? `Looking through ${total.toLocaleString()} ${things}` : `Looking for ${things}`;
  const checking = `Checking ${i.eventNight ? "what's on" : "who's open"}`;
  const [when, day] = whenSaid(i);
  const rides = `Working out the ${i.driving ? "drives" : "rides"}`;
  return [
    { at: 0, say: fits(letters, `${looking} ${where}`, looking) },
    { at: 3.2, say: fits(letters, `${checking} ${when}`, `${checking} ${day}`, checking) },
    { at: 6, say: i.eventNight ? "Reading times and tickets" : "Reading menus and prices" },
    ...(i.stops === 1 ? [] : [{ at: 8.6, say: fits(letters, `${rides} between them`, rides) }]),
    { at: 11.2, say: `Keeping it under GHS ${i.budget.toLocaleString()}` },
    { at: 14, say: "Checking it over" },
    { at: 17.5, say: "Writing it up" },
    { at: 30, say: fits(letters, "Still on it. This one takes longer", "Still on it") },
  ];
}

/** About how long a plan takes to come, in seconds, for the bar. */
const USUAL_SECS = 16;

/* ── The screen ───────────────────────────────────────────────────────── */

/** A row while it is built: what it rolls through, or the film or event they picked, in its place from the start. */
type Row = { options: Option[]; face: Face | null };

/**
 * Being built; landing, stop by stop; the real map under the drawn one; the drawn one going; and at rest, which is
 * plain again: whatever a movement did, that is what stays.
 */
type Stage = "building" | "landing" | "mapped" | "leaving" | "rest";

/**
 * The plan: built in front of them, then revealed (owner, 2 Nov 2026; the building redesigned 27 Dec).
 *
 * One screen for both. While `itinerary` is null the map searches and each stop tries places in their area; when it
 * comes, the pins and rows go to the real stops, the total and the buttons take the bar's place and the real map
 * opens under the drawn one. Opened again later, the route draws itself and the stops arrive as blocks. Everything
 * that changes a plan, swapping a stop, menus, getting there, pickups, lives on the full plan, a tap away.
 */
export function PlanReveal({
  itinerary,
  inputs,
  film = null,
  saving,
  saved,
  onSave,
  onOpenFull,
  onClose,
}: {
  /** Null while it is being built. */
  itinerary: Itinerary | null;
  inputs: PlanInputs;
  /** The film they are planning round, if they are: shown in its place while the rest is built. */
  film?: FilmPick | null;
  saving: boolean;
  saved: boolean;
  onSave: () => void;
  onOpenFull: () => void;
  onClose: () => void;
}) {
  const look = useLook();
  const c = look.colors;
  const insets = useSafeAreaInsets();
  const { width, height, letters } = useRoom();
  const reduced = useReducedMotion();
  // Shorter on a shorter phone, so the stops are on the screen with it.
  const mapH = Math.round(Math.min(MAP_H, Math.max(170, height * 0.31)));
  const tones = stopColours(look);
  // A handful of confetti the moment it is saved, not on every visit to a saved plan.
  const [fire, setFire] = useState(0);
  const wasSaved = useRef(saved);
  useEffect(() => {
    if (saved && !wasSaved.current) setFire((f) => f + 1);
    wasSaved.current = saved;
  }, [saved]);

  /* The landing: timers rather than animations finishing, so it always ends at rest. */
  const [stage, setStage] = useState<Stage>(itinerary ? "rest" : "building");
  const [settled, setSettled] = useState(0);
  // Built in front of them, so its blocks are here already and do not arrive again.
  const [built] = useState(!itinerary);
  const making = !itinerary;
  useEffect(() => {
    if (!itinerary) {
      setSettled(0);
      setStage("building");
      return;
    }
    if (stage === "rest") return;
    const last = 160 + (itinerary.stops.length - 1) * 270;
    const waits = itinerary.stops.map((_, i) =>
      setTimeout(() => {
        setSettled(i + 1);
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }, 160 + i * 270)
    );
    // The bar fills, then makes way for the total.
    waits.push(setTimeout(() => setStage("landing"), 260));
    waits.push(setTimeout(() => void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), last + 260));
    // The real map costs a moment to open, so only once the pins are standing still.
    waits.push(setTimeout(() => setStage("mapped"), last + 560));
    waits.push(setTimeout(() => setStage("leaving"), last + 1250));
    waits.push(setTimeout(() => setStage("rest"), last + 1700));
    return () => waits.forEach(clearTimeout);
    // `stage` is read once, when the plan comes: at rest already means it was opened, not built.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itinerary]);

  /* What there is to try, read once as the building starts. */
  const [tries, setTries] = useState<Tries | null>(null);
  useEffect(() => {
    if (!making) return;
    let on = true;
    const give = (t: Tries) => {
      if (!on) return;
      on = false;
      clearTimeout(late);
      setTries(t);
    };
    // On a slow line the screen goes on without real places rather than standing empty.
    const late = setTimeout(() => give({ places: [], total: null, picked: null }), 4000);
    void fetchTries(inputs, film).then(give);
    return () => {
      on = false;
      clearTimeout(late);
    };
    // The answers do not change while a plan is built from them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [making]);

  const where = whereSaid(inputs).short;
  const picked = tries?.picked ?? (film ? { name: film.title, sub: ["Film", film.cinema].filter(Boolean).join(" · "), time: film.time, lat: null, lng: null } : null);
  const { rows, dots } = useMemo((): { rows: Row[]; dots: Pt[] } => {
    // As many as fit above the bar; the plan itself can scroll.
    const fit = Math.max(2, Math.floor((height - insets.top - mapH - 126 - (insets.bottom + 82) + 39) / 107));
    let roles = rolesFor(inputs);
    const role = tries?.picked?.role;
    // A place they picked is the stop of its own kind, or the last that is not the meal.
    const own = role ? ([roles.indexOf(role), roles.reduce((last, r, i) => (r === "meal" ? last : i), -1)].find((i) => i >= 0) ?? 0) : -1;
    if (role) {
      roles = roles.filter((_, i) => i !== own);
    } else if (picked) {
      // One of the stops is the film or the event itself.
      const out = roles.indexOf(inputs.eventNight ? "event" : "activity");
      roles = roles.filter((_, i) => i !== (out < 0 ? roles.length - 1 : out));
    }
    const laid = layOut(roles.slice(0, fit - (picked ? 1 : 0)), tries, where, width, mapH);
    const out = laid.rows.map((options): Row => ({ options, face: null }));
    if (picked && role) {
      // It stands where it will be while the others roll. When, the plan says.
      out.splice(Math.min(own, out.length), 0, { options: [{ id: "picked", name: picked.name, sub: picked.sub, at: laid.pickedAt }], face: null });
    } else if (picked) {
      const face: Face = { time: picked.time ? small(time12(picked.time.slice(0, 5))) : "", name: picked.name, sub: picked.sub, cost: null };
      // First when it starts with the outing, second when there is time for something before it.
      const first = !picked.time || minutesOf(picked.time) - minutesOf(inputs.startTime) < 60;
      out.splice(first ? 0 : 1, 0, { options: [{ id: "picked", name: face.name, sub: face.sub, at: laid.pickedAt }], face });
    }
    return { rows: out, dots: laid.dots };
    // Laid out again only when the places come, or a film that was still being read: a new shuffle on every render would move them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tries, picked?.name, width, mapH]);
  const at = useTrying(
    useMemo(() => rows.map((r) => r.options), [rows]),
    making
  );
  const optionOf = (i: number): Option | null => rows[i]?.options[Math.min(at[i] ?? 0, rows[i].options.length - 1)] ?? null;

  const count = itinerary ? itinerary.stops.length : rows.length;
  const landing = useMemo(() => (itinerary ? pinSpots(itinerary, width, mapH) : []), [itinerary, width, mapH]);
  const targets = useMemo(
    () => Array.from({ length: count }, (_, i) => (i < settled ? (landing[i] ?? null) : (optionOf(i)?.at ?? null))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [count, settled, landing, rows, at]
  );
  const from = useMemo(() => ({ x: width / 2, y: mapH / 2 + 5 }), [width, mapH]);

  const rest = stage === "rest";
  const title = (
    <Display size={32} weight="700">
      {itinerary ? itinerary.title : headingFor(inputs)}
    </Display>
  );
  const said = itinerary ? itinerary.notice || itinerary.budget_note : null;
  const note = said ? (
    <View style={{ borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: look.tileEdge, padding: 12 }}>
      <Body size={14} tone="secondary">
        {said}
      </Body>
    </View>
  ) : null;
  const head = (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <Body size={14} weight="600" tone="secondary">
          {`${longDate(itinerary?.date ?? inputs.date)} · ${forParty(inputs.partySize)}`}
        </Body>
        {itinerary && !rest ? <Rise key="title">{title}</Rise> : title}
      </View>
      {note && !rest ? <Rise delay={140}>{note}</Rise> : note}
    </View>
  );

  return (
    <LookScreen band="none">
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }} showsVerticalScrollIndicator={false} scrollEnabled={!making}>
        <View style={{ height: mapH + insets.top, paddingTop: insets.top, backgroundColor: look.id === "daylight" ? "#F3F4F6" : look.tile }}>
          {itinerary && stage !== "building" && stage !== "landing" ? <RouteMap itinerary={itinerary} height={mapH} /> : null}
          {rest ? null : <TryMap width={width} height={mapH} top={insets.top} dots={dots} from={from} targets={targets} tones={tones} leaving={stage === "leaving"} />}
          {itinerary ? (
            <View style={{ position: "absolute", left: GUTTER, top: insets.top + 8 }}>
              <RoundButton label="Close" onPress={onClose} filled>
                <Symbol name="xmark" size={16} weight="bold" color={look.onPrimary} />
              </RoundButton>
            </View>
          ) : null}
        </View>

        <View style={{ paddingHorizontal: GUTTER, paddingTop: 20, gap: 12 }}>
          {rest ? head : <Ease>{head}</Ease>}

          {itinerary && rest
            ? itinerary.stops.map((s, i) => {
                const b = tones[i % tones.length];
                const hop = itinerary.hops[i];
                const face = faceOf(s);
                const still = reduced || built;
                return (
                  <View key={`${s.venue_id}-${i}`} style={{ gap: 10 }}>
                    <Animated.View entering={still ? undefined : FadeInDown.delay(900 + i * 160).duration(420)}>
                      <View style={[BLOCK, { borderRadius: 24, backgroundColor: b.bg }]}>
                        <StopFace face={face} color={b.fg} />
                      </View>
                    </Animated.View>
                    {hop && i < itinerary.stops.length - 1 ? (
                      <Animated.View entering={still ? undefined : FadeInDown.delay(980 + i * 160).duration(380)} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingLeft: 16 }}>
                        <Symbol name="car.fill" size={13} color={c.textSecondary} />
                        <Body size={12} weight="600" tone="secondary">
                          {hopSays(hop, inputs.driving)}
                        </Body>
                      </Animated.View>
                    ) : null}
                  </View>
                );
              })
            : Array.from({ length: count }, (_, i) => {
                const stop = itinerary?.stops[i];
                const hop = itinerary?.hops[i];
                return (
                  <View key={i} style={{ gap: 10 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                    <BuildingStop
                      n={i + 1}
                      tone={tones[i % tones.length]}
                      option={optionOf(i) ?? { id: `more${i}`, name: "One more stop", sub: where, at: null }}
                      face={stop && i < settled ? faceOf(stop) : (rows[i]?.face ?? null)}
                    />
                    {i < count - 1 && (!itinerary || hop) ? <BuildingHop says={hop && i + 1 < settled ? hopSays(hop, inputs.driving) : null} /> : null}
                  </View>
                );
              })}
        </View>
      </ScrollView>

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: GUTTER,
          paddingTop: 12,
          paddingBottom: insets.bottom + 10,
          backgroundColor: c.background,
          borderTopWidth: 1,
          borderTopColor: look.tileEdge,
          gap: 10,
        }}
      >
        {itinerary && stage !== "building" ? (
          <Bar itinerary={itinerary} party={inputs.partySize} saved={saved} saving={saving} onSave={onSave} onOpenFull={onOpenFull} rise={built} />
        ) : (
          <BuildStatus steps={stepsSaid(inputs, tries?.total ?? null, letters)} usual={USUAL_SECS} done={!making} label="Building your plan" />
        )}
      </View>
      <Confetti fire={fire} />
    </LookScreen>
  );
}

/**
 * The total and the two buttons. `rise` when they are taking the building bar's place.
 *
 * The total is as big as fits on one line beside the buttons, however long it is: "GHS 12,480" broke in two on a
 * 360-wide phone, and on any phone while Save said Saving (27 Dec 2026). Save keeps one width whatever it says.
 */
function Bar({
  itinerary,
  party,
  saved,
  saving,
  onSave,
  onOpenFull,
  rise,
}: {
  itinerary: Itinerary;
  party: number;
  saved: boolean;
  saving: boolean;
  onSave: () => void;
  onOpenFull: () => void;
  rise: boolean;
}) {
  const { width, big, text, narrow } = useRoom();
  const total = `GHS ${Math.round(itinerary.est_total_ghs).toLocaleString()}`;
  // Too narrow for the total beside two buttons: it goes above them.
  const stacked = width / text < 340;
  const gap = narrow ? 10 : 12;
  const pad = narrow ? 14 : 18;
  const saveW = Math.max(narrow ? 80 : 86, Math.ceil(53 * text) + 20);
  const room = width - GUTTER * 2 - (64 * text + pad * 2 + 3) - saveW - gap * 2;
  // The widest letters of the three looks, as a share of their size (measured).
  const size = stacked ? 26 : Math.max(14, Math.min(26, Math.floor(room / (total.length * (total.length > 7 ? 0.574 : 0.61) * big))));
  const label = <Body size={12} weight="600" tone="secondary">{`Total ${forParty(party)}`}</Body>;
  const sum = (
    <Display size={size} weight="800">
      {total}
    </Display>
  );
  const own = stacked ? { flex: 1, paddingHorizontal: 8 } : null;
  const full = <LookButton label="Full plan" kind="outline" onPress={onOpenFull} style={own ?? { paddingHorizontal: pad }} />;
  const save = <LookButton label={saved ? "Saved" : saving ? "Saving" : "Save"} onPress={onSave} disabled={saving || saved} style={own ?? { width: saveW, paddingHorizontal: 8 }} />;
  const inside = stacked ? (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {label}
        {sum}
      </View>
      <View style={{ flexDirection: "row", gap }}>
        {full}
        {save}
      </View>
    </View>
  ) : (
    <View style={{ flexDirection: "row", alignItems: "center", gap }}>
      <View style={{ flex: 1 }}>
        {label}
        {sum}
      </View>
      {full}
      {save}
    </View>
  );
  return rise ? <Rise>{inside}</Rise> : inside;
}
