import { useState, type ReactNode } from "react";
import { LayoutAnimation, Pressable, TextInput, View } from "react-native";
import * as Haptics from "expo-haptics";
import { Body, Display } from "../look";
import { PressScale } from "../motion";
import { Symbol } from "../Symbol";
import { EDGE } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";
import { HAIRLINE } from "../../theme";

/*
 * What somebody can change about themselves (owner, 1 Jan 2027: "where users
 * can change their birth dates and stuff"). Each line opens where it is, like
 * the menu on a place's page, and saves as it is changed: no sheet to open,
 * and nothing to press at the end of it.
 */

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** The 29th of February can be chosen, and is greeted on the 28th in a year without one. */
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Whether today is the day, by the phone's own calendar. */
export function isToday(day: number | null, month: number | null, now = new Date()): boolean {
  if (day == null || month == null) return false;
  const leap = new Date(now.getFullYear(), 1, 29).getMonth() === 1;
  return now.getMonth() + 1 === month && now.getDate() === (month === 2 && day === 29 && !leap ? 28 : day);
}

/** The opening and closing of a line, for whatever changes in the same breath. */
export const unfold = () => LayoutAnimation.configureNext(LayoutAnimation.create(230, "easeInEaseOut", "opacity"));

/** One thing about somebody: what it is, what it says now, and what it opens to. */
export function About({ title, value, missing, open, onPress, line = true, children }: { title: string; /** Null while there is none. */ value: string | null; /** Said in its place then. */ missing: string; open: boolean; onPress: () => void; line?: boolean; children: ReactNode }) {
  const c = useLook().colors;
  return (
    <View style={{ marginHorizontal: EDGE, borderTopWidth: line ? HAIRLINE : 0, borderTopColor: c.border }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${value ?? "not set"}`}
        onPress={() => {
          void Haptics.selectionAsync();
          onPress();
        }}
        style={({ pressed }) => ({ minHeight: 58, flexDirection: "row", alignItems: "center", gap: 12, opacity: pressed ? 0.6 : 1 })}
      >
        <Display size={21} weight="800" style={{ lineHeight: 28, letterSpacing: -0.7 }}>
          {title}
        </Display>
        <Body size={16} weight={value ? "500" : "700"} tone="secondary" color={value ? undefined : c.accent} numberOfLines={1} style={{ flex: 1, textAlign: "right" }}>
          {value ?? missing}
        </Body>
        <Symbol name={open ? "chevron.up" : "chevron.down"} size={13} weight="semibold" color={c.textTertiary} />
      </Pressable>
      {open ? children : null}
    </View>
  );
}

/** The name is written as it is typed, at the top of the page too, and kept when the keyboard goes. */
export function NameField({ value, onType, onDone }: { value: string; onType: (name: string) => void; onDone: () => void }) {
  const look = useLook();
  const c = look.colors;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", height: 54, borderRadius: 27, backgroundColor: c.backgroundElement, paddingLeft: 20, paddingRight: 6, marginTop: 2, marginBottom: 16 }}>
      <TextInput
        autoFocus
        value={value}
        onChangeText={onType}
        onBlur={onDone}
        onSubmitEditing={onDone}
        maxLength={60}
        autoCapitalize="words"
        autoCorrect={false}
        autoComplete="name"
        textContentType="name"
        returnKeyType="done"
        placeholder="Your name"
        placeholderTextColor={c.textTertiary}
        selectionColor={c.accent}
        maxFontSizeMultiplier={1.2}
        accessibilityLabel="Your name"
        style={{ flex: 1, height: 54, fontFamily: "Figtree_600SemiBold", fontSize: 18, color: c.text }}
      />
      <PressScale to={0.9} accessibilityRole="button" accessibilityLabel="Save your name" onPress={onDone} style={{ width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: look.primary }}>
        <Symbol name="checkmark" size={16} weight="bold" color={look.onPrimary} />
      </PressScale>
    </View>
  );
}

/**
 * A month, and then a day in it: two taps, and nothing to spin.
 *
 * Never a year, on purpose. It is for knowing which morning to say happy
 * birthday on, and a year would only tell us how old somebody is, which
 * nothing here needs. That the field is not there is the promise.
 */
export function BirthdayField({ day, month, onChange, onRemove }: { day: number | null; month: number | null; /** `done` once the day has been chosen: that is the last of it. */ onChange: (day: number, month: number, done: boolean) => void; onRemove: () => void }) {
  const c = useLook().colors;
  const [shown, setShown] = useState(month);
  const has = day != null && month != null;
  const onAccent = c.textOnBrand;
  return (
    <View style={{ marginTop: -2, paddingBottom: 14 }}>
      {has ? null : (
        <Body size={14} tone="secondary" style={{ lineHeight: 19, marginBottom: 8 }}>
          Day and month only, so we can wish you well.
        </Body>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -3 }}>
        {MONTHS.map((m, i) => {
          const on = shown === i + 1;
          return (
            <Pressable
              key={m}
              accessibilityRole="button"
              accessibilityLabel={m}
              accessibilityState={{ selected: on }}
              onPress={() => {
                void Haptics.selectionAsync();
                // Its days unfold under it the first time.
                if (shown === null) unfold();
                setShown(i + 1);
                // With a day there already, the month alone is a change.
                if (has && !on) onChange(Math.min(day, DAYS[i]), i + 1, false);
              }}
              style={{ width: `${100 / 6}%`, height: 44, paddingHorizontal: 3, justifyContent: "center" }}
            >
              <View style={{ height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.accent : c.backgroundElement }}>
                <Body size={15} weight={on ? "700" : "600"} color={on ? onAccent : c.text} style={{ lineHeight: 20 }}>
                  {m.slice(0, 3)}
                </Body>
              </View>
            </Pressable>
          );
        })}
      </View>
      {shown === null ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", marginTop: 10 }}>
          {Array.from({ length: DAYS[shown - 1] }, (_, i) => i + 1).map((d) => {
            const on = day === d && month === shown;
            return (
              <Pressable
                key={d}
                accessibilityRole="button"
                accessibilityLabel={`${d} ${MONTHS[shown - 1]}`}
                accessibilityState={{ selected: on }}
                onPress={() => onChange(d, shown, true)}
                style={({ pressed }) => ({ width: `${100 / 7}%`, height: 44, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.5 : 1 })}
              >
                <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.accent : "transparent" }}>
                  <Body size={16} weight={on ? "700" : "500"} color={on ? onAccent : c.text} style={{ lineHeight: 21, fontVariant: ["tabular-nums"] }}>
                    {String(d)}
                  </Body>
                </View>
              </Pressable>
            );
          })}
          {/* No month fills its last week, so the way to take it off again has the end of that line. */}
          {has ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Remove your birthday" onPress={onRemove} hitSlop={{ left: 8, right: 8 }} style={({ pressed }) => ({ marginLeft: "auto", height: 44, paddingHorizontal: 8, justifyContent: "center", opacity: pressed ? 0.5 : 1 })}>
              <Body size={15} weight="600" tone="secondary">
                Remove
              </Body>
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}
