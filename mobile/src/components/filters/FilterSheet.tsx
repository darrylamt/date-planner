import { memo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../Text";
import { Button } from "../Button";
import { Symbol } from "../Symbol";
import { NativeSheet, type SheetDetent } from "../native/NativeSheet";
import { GUTTER, HAIRLINE, space } from "../../theme";
import { useTheme } from "../../lib/useTheme";
import { useLook } from "../../lib/appearance";
import { foldIncludes } from "../../lib/fold";
import { options, toggle, type Facet, type Option, type Picked } from "../../lib/filters";

/** How many of a long list are shown before the rest: 177 areas is not a question anybody can answer. */
const FIRST = 12;
const TALL: SheetDetent[] = ["large"];

interface Props<T> {
  visible: boolean;
  onClose: () => void;
  title: string;
  /** Fills the screen, for a long list or a box to type in. Otherwise it is as tall as its choices. */
  tall?: boolean;
  items: T[];
  /** Every facet, for the counts; `show` is the ones this sheet asks about. */
  facets: Facet<T>[];
  show: string[];
  picked: Picked;
  onPick: (p: Picked) => void;
  unit?: (x: T) => string;
  /** "57 places": what the button says it will show. */
  found: string;
  /** Something on in this sheet: lets it all go. */
  onClear?: () => void;
  /** Above the choices: the order, or "Near me". */
  head?: ReactNode;
}

/**
 * What a list can be narrowed by, a heading each. The list behind changes as it is tapped, and the button says how many
 * are left, so there is no "apply" to forget.
 */
export function FilterSheet<T>({ opening, ...p }: Props<T> & { /** Which time it is being opened, from 1; nought before the first. */ opening: number }) {
  return (
    <NativeSheet visible={p.visible} onClose={p.onClose} detents={p.tall ? TALL : undefined}>
      {opening ? <Body key={opening} {...p} /> : null}
    </NativeSheet>
  );
}

/** Left as it was while it slides away, rather than emptying in front of somebody. */
const Body = memo(Inside, (_, next) => !next.visible) as typeof Inside;

function Inside<T>({ onClose, title, tall, items, facets, show, picked, onPick, unit, found, onClear, head }: Props<T>) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  /*
   * Where each choice stood when it was last tapped. A choice left with nothing fades where it is: taken away, it pulls
   * everything under it up, and the chip under somebody's finger is suddenly a different one.
   */
  const [held, setHeld] = useState<Picked>({});

  const groups = facets
    .filter((f) => show.includes(f.key))
    .map((f) => {
      const now = new Map(options(items, facets, f, picked, unit).map((o) => [o.id, o]));
      const was = held[f.key] ?? [];
      const ids = [...was, ...[...now.keys()].filter((id) => !was.includes(id))];
      return { f, opts: ids.map((id): Option => now.get(id) ?? { id, label: f.label(id), count: 0, on: false }) };
    })
    // One choice is no choice, unless it is the one that is on.
    .filter(({ opts }) => opts.length > 1 || opts.some((o) => o.on));

  const tap = (f: Facet<T>, id: string) => {
    // A new town has its own areas, so those start again.
    setHeld(Object.fromEntries(groups.filter((g) => !f.clears?.includes(g.f.key)).map((g) => [g.f.key, g.opts.map((o) => o.id)])));
    onPick(toggle(f, picked, id));
  };

  const inner = (
    <View style={{ paddingHorizontal: GUTTER, paddingTop: space.lg, paddingBottom: space.xl, gap: space.xxl }}>
      {head}
      {groups.length || head ? null : (
        <Text variant="body" tone="secondary">
          There is nothing to narrow this by.
        </Text>
      )}
      {groups.map(({ f, opts }) => (
        <Group key={f.key} facet={f} opts={opts} note={f.note?.(items) ?? null} titled={groups.length > 1 || Boolean(head)} onTap={(id) => tap(f, id)} />
      ))}
    </View>
  );

  return (
    <View style={{ ...(tall ? { flex: 1 } : null), backgroundColor: tall ? c.background : undefined }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          paddingHorizontal: GUTTER,
          paddingVertical: space.md,
          borderBottomWidth: tall ? HAIRLINE : 0,
          borderBottomColor: c.border,
        }}
      >
        <Text variant="title2">{title}</Text>
        {onClear ? (
          <Pressable accessibilityRole="button" hitSlop={12} onPress={onClear}>
            <Text variant="body" tone="tint" weight="600">
              Clear
            </Text>
          </Pressable>
        ) : null}
      </View>

      {tall ? (
        <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets>
          {inner}
        </ScrollView>
      ) : (
        inner
      )}

      <View
        style={{
          paddingHorizontal: GUTTER,
          paddingTop: tall ? space.md : 0,
          // A fitted sheet leaves room for the home bar itself.
          paddingBottom: (tall ? insets.bottom : 0) + space.md,
          borderTopWidth: tall ? HAIRLINE : 0,
          borderTopColor: c.border,
        }}
      >
        <Button title={`Show ${found}`} onPress={onClose} />
      </View>
    </View>
  );
}

/** One facet's choices: the first dozen, whatever is picked, and a way to the rest. */
function Group<T>({ facet, opts, note, titled, onTap }: { facet: Facet<T>; opts: Option[]; note: string | null; titled: boolean; onTap: (id: string) => void }) {
  const c = useTheme();
  const look = useLook();
  const [all, setAll] = useState(false);
  const [words, setWords] = useState("");
  // A few over the dozen are shown rather than hidden behind a tap that would show three.
  const short = opts.length <= FIRST + 3;
  const finding = Boolean(facet.find) && opts.length > 24;
  const typed = words.trim();
  const shown = typed ? opts.filter((o) => foldIncludes(o.label, typed)) : short || all ? opts : opts.filter((o, i) => i < FIRST || o.on);

  return (
    <View style={{ gap: space.md }}>
      {titled || note ? (
        <View style={{ gap: 2 }}>
          {titled ? <Text variant="headline">{facet.title}</Text> : null}
          {note ? (
            <Text variant="footnote" tone="secondary">
              {note}
            </Text>
          ) : null}
        </View>
      ) : null}
      {finding ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, height: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: look.tile, borderWidth: 1, borderColor: look.tileEdge }}>
          <Symbol name="magnifyingglass" size={14} color={c.textSecondary} />
          <TextInput
            value={words}
            onChangeText={setWords}
            placeholder={facet.find}
            placeholderTextColor={c.textSecondary}
            autoCorrect={false}
            returnKeyType="done"
            clearButtonMode="while-editing"
            accessibilityLabel={facet.find}
            style={{ flex: 1, alignSelf: "stretch", padding: 0, color: c.text, fontSize: 16 }}
          />
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {shown.map((o) => (
          <Choice key={o.id} label={o.label} count={o.count} on={o.on} onPress={() => onTap(o.id)} />
        ))}
        {typed && !shown.length ? (
          <Text variant="subheadline" tone="secondary">
            {`No ${facet.title.toLowerCase()} called “${typed}”.`}
          </Text>
        ) : null}
      </View>
      {typed || short || all ? null : (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setAll(true)} style={{ alignSelf: "flex-start" }}>
          <Text variant="subheadline" tone="tint" weight="600">
            {`Show all ${opts.length}`}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/** One choice, with how many things are under it. The same width on as off, so nothing beside it moves when it is tapped. */
export function Choice({ label, count, on, onPress }: { label: string; count?: number; on: boolean; onPress: () => void }) {
  const c = useTheme();
  const look = useLook();
  const none = count === 0 && !on;
  return (
    <Pressable
      onPress={onPress}
      disabled={none}
      accessibilityRole="button"
      accessibilityLabel={count == null ? label : `${label}, ${count}`}
      accessibilityState={{ selected: on, disabled: none }}
      style={({ pressed }) => ({
        minHeight: 42,
        paddingHorizontal: 15,
        flexDirection: "row",
        alignItems: "center",
        gap: 7,
        borderRadius: 21,
        borderWidth: 1,
        backgroundColor: on ? look.primary : look.tile,
        borderColor: on ? look.primary : look.tileEdge,
        opacity: none ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <Text variant="subheadline" weight="600" style={{ color: on ? look.onPrimary : c.text }}>
        {label}
      </Text>
      {count == null ? null : (
        <View style={{ minWidth: 13, alignItems: "center", justifyContent: "center" }}>
          <Text variant="footnote" tabular style={{ color: c.textSecondary, opacity: on ? 0 : 1 }}>
            {count}
          </Text>
          {on ? (
            <View style={{ position: "absolute" }}>
              <Symbol name="checkmark" size={12} weight="bold" color={look.onPrimary} />
            </View>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}
