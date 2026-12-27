/**
 * How every list in the app is narrowed: Venues, Events, Things to do, Movies (owner, 27 Dec 2026: "is there a better
 * way to have the filters on the app?"). A screen says what its things can be told apart by (its facets) and this does
 * the rest, so the four behave the same.
 *
 * Within a facet any one of the picks will do (Osu or Labone); between facets all must hold (Osu, and Italian).
 *
 * Every choice carries how many things it would leave given everything else picked, and one that would leave nothing
 * cannot be tapped. So the filters cannot lead anybody to an empty page.
 */
export interface Facet<T> {
  key: string;
  title: string;
  /** What this thing is, under this facet: none, one or several. */
  of: (item: T) => string[];
  label: (id: string) => string;
  /** One pick at a time, not several. */
  single?: boolean;
  /** The choices in a set order (days, times). Left out: the most common first. */
  order?: (a: string, b: string) => number;
  /** Always these, always there, for the row under the search box: its chips must not move about as things are picked. */
  fixed?: readonly string[];
  /** A pick here lets go of the picks there: a town lets go of the areas, which are inside another one. */
  clears?: string[];
  /** Too many to read (177 areas): what the box that finds one says. */
  find?: string;
  /** A line under the title, when the choices do not speak for themselves. */
  note?: (items: T[]) => string | null;
}

export type Picked = Record<string, string[]>;
export interface Option {
  id: string;
  label: string;
  /** How many things it leaves, with the other facets as they are. */
  count: number;
  on: boolean;
}

/** Everything that passes, leaving some facets out when asked (for a facet's own counts). */
export function narrow<T>(items: T[], facets: Facet<T>[], picked: Picked, except: string[] = []): T[] {
  const used = facets.filter((f) => !except.includes(f.key) && picked[f.key]?.length);
  if (!used.length) return items;
  return items.filter((x) => used.every((f) => f.of(x).some((id) => picked[f.key].includes(id))));
}

/**
 * The choices under one facet, with what each would leave. `unit` names the thing being counted when one thing is
 * several rows: a film is many showings, a class many dates. A pick stays on the list at nought, so it can be undone.
 */
export function options<T>(items: T[], facets: Facet<T>[], facet: Facet<T>, picked: Picked, unit?: (x: T) => string): Option[] {
  const seen = new Map<string, Set<string>>(facet.fixed?.map((id) => [id, new Set()]));
  narrow(items, facets, picked, [facet.key, ...(facet.clears ?? [])]).forEach((x, i) => {
    const u = unit ? unit(x) : String(i);
    for (const id of facet.of(x)) {
      const s = seen.get(id);
      if (s) s.add(u);
      else seen.set(id, new Set([u]));
    }
  });
  const mine = picked[facet.key] ?? [];
  for (const id of mine) if (!seen.has(id)) seen.set(id, new Set());
  const out = [...seen].map(([id, s]) => ({ id, label: facet.label(id), count: s.size, on: mine.includes(id) }));
  const by = facet.order ?? (facet.fixed ? inOrder(facet.fixed) : null);
  return out.sort((a, b) => (by ? by(a.id, b.id) : b.count - a.count || a.label.localeCompare(b.label)));
}

/** Tapped: on goes off, off goes on, and a one-at-a-time facet swaps. */
export function toggle<T>(facet: Facet<T>, picked: Picked, id: string): Picked {
  const mine = picked[facet.key] ?? [];
  const next = mine.includes(id) ? mine.filter((x) => x !== id) : facet.single ? [id] : [...mine, id];
  return { ...without(picked, facet.clears ?? []), [facet.key]: next };
}

/** The picks, with everything under these facets let go. */
export const without = (picked: Picked, keys: string[]): Picked => Object.fromEntries(Object.entries(picked).filter(([k]) => !keys.includes(k)));

/** How many picks are on, under these facets. */
export const howMany = <T,>(facets: Facet<T>[], picked: Picked) => facets.reduce((n, f) => n + (picked[f.key]?.length ?? 0), 0);

/** "live_music" as somebody would say it. */
export const plain = (id: string) => id.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase());

/** A set order, from a list. */
export const inOrder = (ids: readonly string[]) => (a: string, b: string) => ids.indexOf(a) - ids.indexOf(b);
