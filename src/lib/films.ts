import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetchAll";
import { fold } from "./fold";

/*
 * What's on at the cinema, film by film (owner, 26 Dec 2026: "like venues and
 * events, give movies also a page to tap into on the app and create flyers").
 *
 * cinema_showtimes (0086) holds a row per showing. Here they become films,
 * each with its showings at both cinemas, for the app's film pages
 * (/api/films), the shared link (/film/<slug>) and the Flyer maker. Nothing
 * from Next in this file, so scripts can read it too.
 */

/** A row of cinema_showtimes, as much of it as a film page needs. */
export interface FilmRow {
  id: string;
  cinema: string;
  cinema_name: string;
  venue_id: string | null;
  film_slug: string;
  title: string;
  runtime_mins: number | null;
  genres: string[] | null;
  language: string | null;
  release_date: string | null;
  film_url: string | null;
  poster_url: string | null;
  show_date: string;
  show_time: string;
}

const FILM_COLUMNS =
  "id,cinema,cinema_name,venue_id,film_slug,title,runtime_mins,genres,language,release_date,film_url,poster_url,show_date,show_time";

export interface FilmShowing {
  /** The showing's own id: a plan can be built round it, and a flyer finds the poster by it. */
  id: string;
  /** YYYY-MM-DD. */
  date: string;
  /** HH:MM, Accra time. */
  time: string;
  /** Which cinema: its slug, "accra" or "westhills". */
  cinema: string;
}

export interface Film {
  /** Silverbird's own name for it in its address: "dune-part-three". The same at both cinemas. */
  slug: string;
  title: string;
  poster: string | null;
  mins: number | null;
  genres: string[];
  language: string | null;
  /** When it opened, YYYY-MM-DD. */
  release: string | null;
  /** Its page on Silverbird's site. */
  url: string | null;
  /** Soonest first. */
  showings: FilmShowing[];
}

export interface Cinema {
  id: string;
  /** "Accra Mall", "West Hills". */
  name: string;
  venue_id: string | null;
}

/** "Silverbird Cinemas, Accra Mall, Ghana" to "Accra Mall". */
export function cinemaShort(name: string): string {
  return name.replace(/^Silverbird Cinemas,?\s*/i, "").replace(/,\s*Ghana$/i, "").trim() || name;
}

/**
 * How long before a film to start a night round it, so there is a proper
 * meal first: an hour and a quarter at the table and the ride. The places
 * with menus nearest West Hills are in Dansoman, half an hour off. Checked
 * on every showing of a day at both cinemas (26 Dec 2026): the showing
 * picked was in all of them.
 */
export const leadMins = (cinema: string): number => (cinema === "westhills" ? 120 : 90);

/** Every showing from a day on, in a fixed order. */
export async function readShowings(db: SupabaseClient, from: string, to?: string): Promise<FilmRow[]> {
  return fetchAllRows<FilmRow>((a, b) => {
    let q = db.from("cinema_showtimes").select(FILM_COLUMNS).eq("is_active", true).gte("show_date", from);
    if (to) q = q.lte("show_date", to);
    return q.order("show_date").order("show_time").order("id").range(a, b) as unknown as PromiseLike<{ data: FilmRow[] | null; error: unknown }>;
  });
}

/**
 * Showings to films, the most shown first: how many showings a cinema gives a
 * film is its own judgement of what people are coming for.
 */
export function filmsFrom(rows: FilmRow[]): { films: Film[]; cinemas: Cinema[] } {
  const films = new Map<string, Film>();
  const cinemas = new Map<string, Cinema>();
  for (const r of rows) {
    const known = cinemas.get(r.cinema);
    if (!known) cinemas.set(r.cinema, { id: r.cinema, name: cinemaShort(r.cinema_name), venue_id: r.venue_id });
    else if (!known.venue_id && r.venue_id) known.venue_id = r.venue_id;

    let f = films.get(r.film_slug);
    if (!f) {
      f = { slug: r.film_slug, title: r.title.trim(), poster: null, mins: null, genres: [], language: null, release: null, url: null, showings: [] };
      films.set(r.film_slug, f);
    }
    f.poster ??= r.poster_url;
    f.mins ??= r.runtime_mins;
    f.language ??= r.language;
    f.release ??= r.release_date;
    f.url ??= r.film_url;
    for (const g of r.genres ?? []) if (!f.genres.includes(g)) f.genres.push(g);
    f.showings.push({ id: r.id, date: r.show_date, time: r.show_time.slice(0, 5), cinema: r.cinema });
  }
  return {
    films: [...films.values()].sort((a, b) => b.showings.length - a.showings.length || a.title.localeCompare(b.title)),
    cinemas: [...cinemas.values()].sort((a, b) => a.name.localeCompare(b.name)),
  };
}

/** Not one that has already started. Accra is on GMT all year, so UTC is its clock. */
export function stillToCome<T extends { date: string; time: string }>(showings: T[], now = new Date()): T[] {
  const at = now.toISOString();
  const today = at.slice(0, 10);
  const clock = at.slice(11, 16);
  return showings.filter((s) => s.date > today || (s.date === today && s.time > clock));
}

/* ── what it is about ───────────────────────────────────────────────────── */

export interface FilmAbout {
  text: string;
  /** The Wikipedia page the words are from, linked wherever they are shown. */
  url: string;
}

/*
 * Silverbird's own write-ups are theirs, so they are not copied. Wikipedia's
 * opening lines may be (CC BY-SA, credited and linked), and nine of the
 * thirteen films showing on 26 Dec 2026 had a page.
 *
 * Only when the page is certainly this film: the same name, and an opening
 * sentence that calls it a film of the year it opened here or the year
 * before. "King" is otherwise a monarch, and "Hexed" a comedy from 1993. A
 * Nollywood or Ghallywood film must also be called Nigerian or Ghanaian. A
 * film with no such page simply says nothing.
 */
const WIKIPEDIA = "https://en.wikipedia.org/w/api.php";
const letters = (s: string) => fold(s).replace(/[^a-z0-9]/g, "");
const HOME: [string, RegExp][] = [
  ["nollywood", /nigeria|nollywood/i],
  ["ghallywood", /ghana|ghallywood/i],
];

type Wanted = Pick<Film, "slug" | "title" | "release" | "genres">;
type WikiPage = { title: string; missing?: boolean; extract?: string; fullurl?: string };

/** The page is this film, by its name, its first sentence and its year. */
export function isThisFilm(film: Wanted, page: { title: string; extract?: string }): boolean {
  if (letters(page.title.replace(/\s*\([^)]*\)\s*$/, "")) !== letters(film.title)) return false;
  const year = Number(film.release?.slice(0, 4));
  if (!year) return false;
  const first = sentences(page.extract ?? "")[0] ?? "";
  const said = first.match(/\bis (?:an?|the) (?:upcoming )?(\d{4})\b[^.]*\bfilm\b/i);
  if (!said || ![year, year - 1].includes(Number(said[1]))) return false;
  const genres = film.genres.map((g) => g.toLowerCase());
  return HOME.every(([genre, says]) => !genres.includes(genre) || says.test(page.extract ?? ""));
}

/** Split after a full stop that ends a sentence, not one after an initial ("Brian K. Vaughan") or a "Jr.". */
export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[a-z0-9)\]"”’%][.!?]["”’]?)(?<!\b(?:Jr|Sr|Dr|Mr|Mrs|Ms|St|vs|No)\.)\s+(?=[A-Z"“])/)
    .filter(Boolean);
}

/** Most of a screen's worth and no more. */
const ABOUT_MAX = 420;

/**
 * What it is, who is in it and what happens, in the page's own sentences and
 * order. The opening of a film's page is mostly who produced and distributed
 * it, which is not what somebody choosing a film wants, so those are passed
 * over.
 */
export function aboutFrom(extract: string): string {
  const all = sentences(extract);
  if (!all.length) return "";
  const plot = all.findIndex((s, i) => i > 0 && /\b(?:in the film,|the (?:film|story|plot|sequel) (?:follows|centers|centres|sees|is set|tells|depicts|revolves)|^it follows|it (?:tells|depicts) the story|^set (?:in|after|during|years|months)|plot follows)/i.test(s));
  const cast = all.findIndex((s, i) => i > 0 && /\b(?:stars?|starring|features an ensemble|ensemble cast|voices?|reprise|cast includes)\b/i.test(s));
  const keep = [...new Set([0, plot, cast])].filter((i) => i >= 0);
  // The plot is worth more than the cast when both will not fit.
  while (keep.length > 1 && keep.reduce((n, i) => n + all[i].length + 1, 0) > ABOUT_MAX) keep.pop();
  const text = keep.sort((a, b) => a - b).map((i) => all[i]).join(" ");
  if (text.length <= ABOUT_MAX + 40) return text;
  const cut = text.slice(0, ABOUT_MAX);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:]+$/, "")}…`;
}

/** What each film is about, by slug; the ones Wikipedia has no certain page for are left out. Throws when it cannot be asked. */
export async function filmAbouts(films: Wanted[]): Promise<Record<string, FilmAbout>> {
  const names = (f: Wanted) => {
    const year = Number(f.release?.slice(0, 4)) || null;
    return [f.title, ...(year ? [`${f.title} (${year} film)`, `${f.title} (${year - 1} film)`] : []), `${f.title} (film)`];
  };
  const asked = [...new Set(films.flatMap(names))];
  const pages = new Map<string, WikiPage>();
  const goesTo = new Map<string, string>();
  // Twenty openings at most in one answer.
  for (let i = 0; i < asked.length; i += 20) {
    const query = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      redirects: "1",
      prop: "extracts|info",
      inprop: "url",
      exintro: "1",
      explaintext: "1",
      exlimit: "20",
      titles: asked.slice(i, i + 20).join("|"),
    });
    const res = await fetch(`${WIKIPEDIA}?${query}`, { headers: { "User-Agent": "film-summaries/1.0" }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`Wikipedia said ${res.status}`);
    const said = (await res.json()) as { query?: { normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[]; pages?: WikiPage[] } };
    if (!said.query) throw new Error("Wikipedia sent no answer");
    for (const r of [...(said.query.normalized ?? []), ...(said.query.redirects ?? [])]) goesTo.set(r.from, r.to);
    for (const p of said.query.pages ?? []) if (!p.missing) pages.set(p.title, p);
  }
  const out: Record<string, FilmAbout> = {};
  for (const f of films) {
    for (const name of names(f)) {
      let at = name;
      for (let hop = 0; hop < 3 && goesTo.has(at); hop++) at = goesTo.get(at)!;
      const page = pages.get(at);
      if (!page?.extract || !page.fullurl || !isThisFilm(f, page)) continue;
      const text = aboutFrom(page.extract);
      if (text) out[f.slug] = { text, url: page.fullurl };
      break;
    }
  }
  return out;
}
