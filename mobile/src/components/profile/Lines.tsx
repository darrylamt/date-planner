import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import type { SymbolViewProps } from "expo-symbols";
import { Body, Display } from "../look";
import { Symbol } from "../Symbol";
import { Toggle } from "../Toggle";
import { EDGE } from "../venue/VenueTop";
import { useLook } from "../../lib/appearance";
import { HAIRLINE } from "../../theme";

/*
 * What the lists on somebody's own page are made of: the same calm lines as
 * "Good to know" on a place's, each with an icon, a few words, and under them
 * a line only where the words alone would leave somebody guessing.
 */

export function Heading({ children }: { children: string }) {
  return (
    <Display size={27} weight="800" style={{ lineHeight: 36, letterSpacing: -0.9, marginTop: 34, marginBottom: 7, paddingHorizontal: EDGE }}>
      {children}
    </Display>
  );
}

export function Line({ icon, title, sub, onPress, trailing }: { icon: SymbolViewProps["name"]; title: string; sub?: string; /** Left out of one that is only to be read. */ onPress?: () => void; trailing?: ReactNode }) {
  const c = useLook().colors;
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : "text"}
      disabled={!onPress}
      accessibilityLabel={sub ? `${title}. ${sub}` : title}
      onPress={onPress}
      style={({ pressed }) => ({ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, minHeight: 54, paddingVertical: 12, flexDirection: "row", alignItems: "center", gap: 14, opacity: pressed ? 0.6 : 1 })}
    >
      <Words icon={icon} title={title} sub={sub} />
      {trailing ?? (onPress ? <Symbol name="chevron.right" size={13} weight="semibold" color={c.textTertiary} /> : null)}
    </Pressable>
  );
}

/** On or off: the whole line turns it, and a screen reader meets only the switch. */
export function SwitchLine({ icon, title, sub, value, onChange }: { icon: SymbolViewProps["name"]; title: string; sub?: string; value: boolean; onChange: (on: boolean) => void }) {
  const c = useLook().colors;
  return (
    <Pressable
      accessible={false}
      onPress={() => onChange(!value)}
      style={{ marginHorizontal: EDGE, borderTopWidth: HAIRLINE, borderTopColor: c.border, minHeight: 54, paddingVertical: 13, flexDirection: "row", alignItems: "center", gap: 14 }}
    >
      <Words icon={icon} title={title} sub={sub} />
      <Toggle value={value} onValueChange={onChange} accessibilityLabel={sub ? `${title}. ${sub}` : title} track={c.backgroundSelected} />
    </Pressable>
  );
}

function Words({ icon, title, sub }: { icon: SymbolViewProps["name"]; title: string; sub?: string }) {
  const c = useLook().colors;
  return (
    <>
      <Symbol name={icon} size={20} color={c.accent} />
      <View style={{ flex: 1 }}>
        <Body size={16} weight="600" style={{ lineHeight: 21 }}>
          {title}
        </Body>
        {sub ? (
          <Body size={14} tone="secondary" style={{ lineHeight: 19 }}>
            {sub}
          </Body>
        ) : null}
      </View>
    </>
  );
}
