import type { Cinema, Film, FilmShowing } from "./films";
import { datesOf, shortDate, weekday } from "./lineupText";

/*
 * Flyers for what's on at the cinema (owner, 26 Dec 2026: "create flyers for"
 * movies). A film's poster, its showtimes, or several films together, each a
 * flyer spec and a caption. Pure: the Flyer maker fills them in the browser.
 *
 * No price: ours is an estimate, and only Silverbird knows what a seat costs.
 * And never "until": a cinema lists a week at a time, so the last day we hold
 * is not the last day it is on.
 */

export type FilmChoice = Film & { cinemas: Cinema[] };
type Look = { theme: string; format: string };
export type FilmFlyer = { spec: Record<string, unknown>; caption: string };

const LONG_DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const HASHTAGS = "#Accra #ThingsToDoInAccra #AccraMovies #Ghana #DuroPlans";
const CTA = "Plan it on the Duro! app";

const clock = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""}${h < 12 ? "am" : "pm"}`;
};
const length = (mins: number | null) => (mins ? [mins >= 60 ? `${Math.floor(mins / 60)}h` : null, mins % 60 ? `${mins % 60}m` : null].filter(Boolean).join(" ") : null);
const where = (cinemas: Cinema[]) => cinemas.map((c) => c.name).join(" and ");
/** The days they are listed for: "27–31 Dec". */
const span = (showings: FilmShowing[]) => datesOf(showings[0].date, showings[showings.length - 1].date).date;

/** A title in the flyer's two colours: at its colon, else at the space nearest its middle when it is long. */
export function twoParts(title: string): { title: string; title2?: string } {
  const colon = title.indexOf(": ");
  if (colon > 0) return { title: title.slice(0, colon + 1), title2: title.slice(colon + 2) };
  if (title.length <= 24) return { title };
  const spaces = [...title.matchAll(/ /g)].map((m) => m.index!);
  if (!spaces.length) return { title };
  const at = spaces.reduce((a, b) => (Math.abs(b - title.length / 2) < Math.abs(a - title.length / 2) ? b : a));
  return { title: title.slice(0, at), title2: title.slice(at + 1) };
}

/** A cinema's days and times; days in a row with the same times are one line. */
function timesAt(film: FilmChoice, cinema: string): { date: string; day: string; title: string }[] {
  const byDay = new Map<string, string[]>();
  for (const s of film.showings) if (s.cinema === cinema) byDay.set(s.date, [...(byDay.get(s.date) ?? []), s.time]);
  const runs: { first: string; last: string; times: string }[] = [];
  for (const [date, times] of byDay) {
    const line = [...new Set(times)].sort().map(clock).join(", ");
    const cur = runs[runs.length - 1];
    if (cur && cur.times === line && Date.parse(date) - Date.parse(cur.last) === 864e5) cur.last = date;
    else runs.push({ first: date, last: date, times: line });
  }
  return runs.map((r) => ({ ...datesOf(r.first, r.last), title: r.times }));
}

function filmCaption(film: FilmChoice): string {
  const lines = film.cinemas.flatMap((c) => ["", `Silverbird, ${c.name}`, ...timesAt(film, c.id).map((r) => `${r.day} ${r.date}: ${r.title}`)]);
  return [
    `${film.title}, at the cinema in Accra.`,
    [film.genres.slice(0, 3).join(", "), length(film.mins)].filter(Boolean).join(" · "),
    ...lines,
    "",
    "Times are Silverbird's and can change. Make a night of it: dinner, the film and the ride there, planned in a minute on Duro!. Link in bio.",
    "",
    HASHTAGS,
  ].join("\n");
}

/** Its poster, framed whole. */
export function filmPoster(film: FilmChoice, look: Look, today: string): FilmFlyer {
  const first = film.showings[0];
  const soon = Date.parse(first.date) - Date.parse(today) <= 864e5;
  return {
    spec: {
      ...look,
      layout: "photo",
      filmId: first.id,
      badge: soon ? "Now showing" : `From ${LONG_DAY[weekday(first.date)]} ${shortDate(first.date)}`,
      eyebrow: `Silverbird, ${where(film.cinemas)}`,
      title: film.title,
      sub: [film.genres.slice(0, 3).join(", "), length(film.mins)].filter(Boolean).join(" · ") || undefined,
      cta: CTA,
    },
    caption: filmCaption(film),
  };
}

/**
 * Every time it is on, by cinema. The days lead and their dates sit under the
 * times, with no third column: the times get the width, since one cut short
 * is worse than none. Past a week a day could be either, so the dates lead.
 */
export function filmTimes(film: FilmChoice, look: Look): FilmFlyer {
  const week = Date.parse(film.showings[film.showings.length - 1].date) - Date.parse(film.showings[0].date) < 7 * 864e5;
  const rows = (cinema: string) => timesAt(film, cinema).map((r) => (week ? { date: r.day, title: r.title, sub: r.date } : { date: r.date, title: r.title, sub: r.day }));
  return {
    spec: {
      ...look,
      layout: "list",
      eyebrow: `Showtimes · ${span(film.showings)}`,
      ...twoParts(film.title),
      sections: film.cinemas.map((c) => ({ heading: c.name, rows: rows(c.id) })),
      cta: CTA,
    },
    caption: filmCaption(film),
  };
}

/** Several films: which cinema on the stub, since most are on every day. */
export function filmsTogether(films: FilmChoice[], look: Look, layout: "schedule" | "list", cinemas: number): FilmFlyer {
  const all = films.flatMap((f) => f.showings).sort((a, b) => a.date.localeCompare(b.date));
  const stub = (f: FilmChoice) => (f.cinemas.length > 1 && f.cinemas.length === cinemas ? (cinemas === 2 ? "Both cinemas" : "All cinemas") : f.cinemas[0].name);
  return {
    spec: {
      ...look,
      layout,
      eyebrow: `Silverbird · ${span(all)}`,
      title: "Now showing",
      title2: "in Accra.",
      sections: [{ rows: films.map((f) => ({ date: stub(f), title: f.title, sub: [f.genres.slice(0, 2).join(", "), length(f.mins)].filter(Boolean).join(" · ") || undefined })) }],
      cta: CTA,
    },
    caption: [
      `At the cinema in Accra, ${span(all)}.`,
      "",
      ...films.map((f) => `${f.title} (${where(f.cinemas)})`),
      "",
      "Every showtime is on Duro!, with dinner before or after and the ride there: link in bio.",
      "",
      HASHTAGS,
    ].join("\n"),
  };
}
