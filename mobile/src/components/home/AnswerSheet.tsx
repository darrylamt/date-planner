import { useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Haptics from "expo-haptics";
import { Symbol } from "../Symbol";
import { SkeletonRows } from "../Skeleton";
import { Body, Display, LookButton, RoundButton } from "../look";
import { NativeSheet } from "../native/NativeSheet";
import { TimeStrip } from "../plan/TimeStrip";
import { PeopleCounter, budgetHint, forParty } from "../redesign/Questions";
import { DayPicker } from "../redesign/Questions2";
import { GUTTER } from "../../theme";
import { useLook } from "../../lib/appearance";
import { BUDGET_MAX, BUDGET_STEP } from "../../lib/budget";
import { fetchAreas } from "../../lib/data";
import { clock, dayOf, startsOn, type Mine } from "../../lib/homePlan";
import { currentPlace, locationAvailable } from "../../lib/location";
import { DEFAULT_CITY } from "../../lib/planConstants";
import { notice } from "../../lib/pop";
import type { Area, PlanInputs } from "../../lib/types";

/*
 * The questions behind the tags on Home's photo (1 Jan 2027), each in a sheet
 * of its own. Everything in them is a tap: the planner's dial, its sun and the
 * loop drawn on its map would pull the sheet down with them.
 */
export type Asking = "people" | "where" | "when" | "money";

/** The city chosen last time, here and in the planner (CityMenu). */
export const LAST_CITY = "duro.city.last";
const MONEY = [200, 400, 600, 800, 1000, 1500, 2000, 3000];
/** As many areas as the planner takes. */
const MOST_AREAS = 4;
/** The busy ones first; the rest are a tap away. */
const AREAS_FIRST = 14;

export function AnswerSheet({ asking, inputs, onSet, onClose }: { asking: Asking | null; inputs: PlanInputs; onSet: (patch: Partial<Mine>) => void; onClose: () => void }) {
  // What was asked stays drawn while its sheet goes down.
  const last = useRef<Asking>("when");
  if (asking) last.current = asking;
  const short = last.current;
  return (
    <>
      <NativeSheet visible={asking !== null && asking !== "where"} onClose={onClose}>
        <View style={{ paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 10, gap: 20 }}>
          {short === "people" ? (
            <>
              <Display size={28}>How many of you?</Display>
              <PeopleCounter inputs={inputs} update={(p) => p.partySize && onSet({ people: p.partySize })} />
            </>
          ) : short === "money" ? (
            <Money inputs={inputs} onSet={onSet} />
          ) : (
            <When inputs={inputs} onSet={onSet} />
          )}
          <LookButton label="Done" onPress={onClose} />
        </View>
      </NativeSheet>
      <NativeSheet visible={asking === "where"} onClose={onClose} detents={["medium", "large"]}>
        <Where inputs={inputs} onSet={onSet} onClose={onClose} open={asking === "where"} />
      </NativeSheet>
    </>
  );
}

/** A choice among a few: filled when it is the one. */
function Choice({ label, on, onPress, icon }: { label: string; on: boolean; onPress: () => void; icon?: "location.fill" | "dice.fill" }) {
  const look = useLook();
  const ink = on ? look.onPrimary : look.colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      onPress={() => {
        void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => ({
        height: 44,
        paddingHorizontal: 17,
        borderRadius: 22,
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        backgroundColor: on ? look.primary : look.tile,
        borderWidth: 1,
        borderColor: on ? look.primary : look.tileEdge,
        transform: [{ scale: pressed ? 0.96 : 1 }],
      })}
    >
      {icon ? <Symbol name={icon} size={14} weight="semibold" color={ink} /> : null}
      <Body size={15} weight="600" color={ink}>
        {label}
      </Body>
    </Pressable>
  );
}

function When({ inputs, onSet }: { inputs: PlanInputs; onSet: (patch: Partial<Mine>) => void }) {
  const now = new Date();
  // Only the times still to come today; late at night there are none, and the day moves on to tomorrow by itself.
  const starts = startsOn(inputs.date, now);
  return (
    <>
      <Display size={28}>When?</Display>
      <DayPicker value={inputs.date} onChange={(date) => onSet({ date, start: inputs.startTime })} />
      <View style={{ marginHorizontal: -GUTTER }}>
        {/* Placed again for another day: today's times start later. */}
        <TimeStrip
          key={inputs.date === dayOf(now) ? "today" : "another day"}
          options={starts.map((t) => ({ value: t, label: clock(t) }))}
          value={inputs.startTime}
          onChange={(start) => onSet({ start, date: inputs.date })}
        />
      </View>
    </>
  );
}

function Money({ inputs, onSet }: { inputs: PlanInputs; onSet: (patch: Partial<Mine>) => void }) {
  const look = useLook();
  const set = (n: number) => {
    const budget = Math.max(0, Math.min(BUDGET_MAX, n));
    if (budget === inputs.budget) return;
    void Haptics.selectionAsync();
    onSet({ budget });
  };
  // A step that suits the size of it: fifty at two hundred, a hundred at a thousand, five hundred from three thousand.
  const step = BUDGET_STEP * (inputs.budget >= 3000 ? 10 : inputs.budget > 1000 ? 4 : inputs.budget > 400 ? 2 : 1);
  return (
    <>
      <Display size={28}>What&apos;s the budget?</Display>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <RoundButton label={`GHS ${step} less`} onPress={() => set(inputs.budget - step)} size={56}>
          <Symbol name="minus" size={20} weight="bold" color={inputs.budget <= 0 ? look.colors.textTertiary : look.colors.text} />
        </RoundButton>
        <View style={{ alignItems: "center", flex: 1 }} accessible accessibilityLabel={`GHS ${inputs.budget} ${forParty(inputs.partySize)}`}>
          <Body size={14} weight="600" tone="secondary">
            GHS
          </Body>
          <Display size={56} weight="800" center numberOfLines={1}>
            {inputs.budget.toLocaleString("en-GB")}
          </Display>
          <Body size={14} weight="600" tone="secondary">
            {forParty(inputs.partySize)}
          </Body>
        </View>
        <RoundButton label={`GHS ${step} more`} onPress={() => set(inputs.budget + step)} size={56} filled>
          <Symbol name="plus" size={20} weight="bold" color={look.onPrimary} />
        </RoundButton>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center" }}>
        {MONEY.map((n) => (
          <Choice key={n} label={n.toLocaleString("en-GB")} on={inputs.budget === n} onPress={() => set(n)} />
        ))}
      </View>
      <Body size={14} tone="secondary" center>
        {budgetHint(inputs.budget, inputs.partySize, Boolean(inputs.driving))}
      </Body>
    </>
  );
}

let areasKept: Area[] | null = null;

function Where({ inputs, onSet, onClose, open }: { inputs: PlanInputs; onSet: (patch: Partial<Mine>) => void; onClose: () => void; open: boolean }) {
  const look = useLook();
  const [areas, setAreas] = useState<Area[] | null>(areasKept);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [finding, setFinding] = useState(false);
  useEffect(() => {
    if (!open || areas) return;
    let live = true;
    setFailed(false);
    fetchAreas()
      .then((rows) => {
        areasKept = rows;
        if (live) setAreas(rows);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [open, areas]);

  const city = inputs.city || DEFAULT_CITY;
  const size = new Map<string, number>();
  for (const a of areas ?? []) size.set(a.city || DEFAULT_CITY, (size.get(a.city || DEFAULT_CITY) ?? 0) + (a.places ?? 1));
  const cities = [...size].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const here = (areas ?? []).filter((a) => (a.city || DEFAULT_CITY) === city).sort((a, b) => (b.places ?? 0) - (a.places ?? 0) || a.name.localeCompare(b.name));
  // One that is chosen is always in sight, wherever it comes in the list.
  const shown = all ? here : here.filter((a, i) => i < AREAS_FIRST || inputs.areaIds.includes(a.id));

  const anywhere = () => {
    onSet({ where: undefined });
    onClose();
  };
  const nearMe = async () => {
    if (finding) return;
    setFinding(true);
    const at = await currentPlace();
    setFinding(false);
    if (at === "denied") return notice("Location is off", "Turn on location for Duro in Settings to plan near you, or pick an area.");
    if (at === "unavailable") return notice("Could not find you", "Pick an area instead, or try again in a moment.");
    onSet({ where: { near: at, areaIds: [], areaNames: ["near you"] } });
    onClose();
  };
  const toggle = (a: Area) => {
    const ids = inputs.areaIds.includes(a.id) ? inputs.areaIds.filter((x) => x !== a.id) : [...inputs.areaIds, a.id].slice(-MOST_AREAS);
    const names = ids.map((id) => here.find((x) => x.id === id)?.name).filter((n): n is string => Boolean(n));
    onSet({ where: ids.length ? { areaIds: ids, areaNames: names } : undefined, city });
  };
  const move = (next: string) => {
    if (next === city) return;
    setAll(false);
    void AsyncStorage.setItem(LAST_CITY, next).catch(() => undefined);
    // None of the areas already chosen are in the new one.
    onSet({ city: next, where: undefined });
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingTop: 14, paddingBottom: 20, gap: 18 }} showsVerticalScrollIndicator={false}>
        <Display size={28} style={{ paddingHorizontal: GUTTER }}>
          Where?
        </Display>
        {cities.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: GUTTER }} style={{ flexGrow: 0 }}>
            {cities.map((name) => (
              <Choice key={name} label={name} on={name === city} onPress={() => move(name)} />
            ))}
          </ScrollView>
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: GUTTER }}>
          <Choice icon="dice.fill" label="Anywhere" on={inputs.surpriseMe} onPress={anywhere} />
          {locationAvailable() ? <Choice icon="location.fill" label={finding ? "Finding you" : "Near me"} on={Boolean(inputs.near)} onPress={() => void nearMe()} /> : null}
        </View>
        <View style={{ height: 1, backgroundColor: look.tileEdge, marginHorizontal: GUTTER }} />
        {areas ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: GUTTER }}>
            {shown.map((a) => (
              <Choice key={a.id} label={a.name} on={inputs.areaIds.includes(a.id)} onPress={() => toggle(a)} />
            ))}
            {shown.length < here.length ? <Choice label={`${here.length - shown.length} more`} on={false} onPress={() => setAll(true)} /> : null}
          </View>
        ) : failed ? (
          <Body tone="secondary" style={{ paddingHorizontal: GUTTER }}>
            We could not load the areas. Check your connection and open this again.
          </Body>
        ) : (
          <SkeletonRows rows={4} thumb={0} />
        )}
      </ScrollView>
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 10, paddingBottom: 26 }}>
        <LookButton label="Done" onPress={onClose} />
      </View>
    </View>
  );
}
