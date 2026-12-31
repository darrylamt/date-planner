/**
 * Durobot's list of what is on (src/lib/chat/eventList.ts), on made-up
 * events: that nothing is left off or shown twice, that it is in order, and
 * that the numbers it gives are the numbers it shows. And which events a
 * reply names, for their cards (cards.ts). No network, no database.
 *
 *   npm run list:check
 */
import { cardCandidates, namedIn } from "../src/lib/chat/cards";
import { holdsMore, joinLists, listCards, makeList, withoutDoubles } from "../src/lib/chat/eventList";
import type { ChatCard, ChatListRow } from "../src/lib/types";

let failed = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) failed += 1;
  console.log(`${ok ? "  ok " : "FAIL "} ${what}`);
};
const row = (id: string, title: string, date: string, start: string | null = null, more: Partial<ChatListRow> = {}): ChatListRow => ({ id, title, date, start, where: "Osu", price: null, image: null, venue_id: "v1", ...more });
const titles = (rows: { title: string }[]) => rows.map((r) => r.title).join(", ");

// In order: by day, then by time, and one with no time last on its day.
const list = makeList("2026-12-31", "2027-01-03", true, [row("3", "Late", "2027-01-01", "22:00"), row("4", "Some time", "2026-12-31"), row("1", "First", "2026-12-31", "18:00"), row("2", "Second", "2026-12-31", "20:00")], []);
check(titles(list.events) === "First, Second, Some time, Late", "by day, then by time, with no time last");

// A thing on three days is three rows and one event.
const run = ["2026-12-31", "2027-01-01", "2027-01-02"].map((d) => row("5", "Art fair", d, "10:00"));
const art = makeList("2026-12-31", "2027-01-02", true, run, [row("6", "Pottery class", "2027-01-01")]);
check(art.events.length === 3 && art.counts.events === 1 && art.counts.activities === 1, "counts what is on, not how many days it is on for");

// One night under two names is one night; two sittings and two different nights are not.
const night = (title: string, start_time: string | null, image_url: string | null = null, venue_id = "v1") => ({ title, venue_id, event_date: "2027-01-02", start_time, image_url });
check(titles(withoutDoubles([night("ZimaWorld", "20:00"), night("Zima World: The Launch Party", "20:00", "x.jpg")])) === "Zima World: The Launch Party", "a night listed under two names is there once, with its poster");
check(withoutDoubles([night("Sunset Cruise", "16:00"), night("Sunset Cruise with Dinner", "18:00")]).length === 2, "two sittings are two");
check(withoutDoubles([night("Karaoke Night", null), night("Karaoke Night at Bloom", null, null, "v2")]).length === 2, "the same name at two places is two");
check(withoutDoubles([night("Party", "20:00"), night("Beach Party", "20:00")]).length === 2, "a short common word does not join two nights");

// Several searches in one message make one list, and nothing in it twice.
const a = makeList("2026-12-31", "2027-01-01", true, [row("1", "First", "2026-12-31"), row("2", "Second", "2027-01-01")], []);
const b = makeList("2027-01-01", "2027-01-03", true, [row("2", "Second", "2027-01-01"), row("3", "Third", "2027-01-03")], []);
const joined = joinLists([a, b])!;
check(titles(joined.events) === "First, Second, Third" && joined.from === "2026-12-31" && joined.to === "2027-01-03", "two searches are one list, without repeats, over all their days");
const aside = makeList("2027-01-01", "2027-01-01", false, [row("9", "On the way", "2027-01-01")], []);
check(titles(joinLists([aside, a])!.events) === "First, Second", "a search made on the way is not added to the list that was asked for");
check(joinLists([]) === null && joinLists([makeList("2026-12-31", "2026-12-31", true, [], [])]) === null, "nothing on is no list");

// The button for the rest, and what an older app is sent.
const card = (title: string): ChatCard => ({ kind: "event", title, subtitle: "", detail: null, image_url: null, venue_id: null, lat: null, lng: null, link: null }) as ChatCard;
check(holdsMore(a, [card("First")]) && !holdsMore(a, [card("First"), card("Second")]), "the rest is offered only while there is a rest");
const old = listCards(art, 20);
check(old.length === 2 && old[1].activity === true && !old[0].activity, "an older app gets one card for each, and a class is not called an event");
check(listCards(makeList("2027-01-01", "2027-01-31", true, Array.from({ length: 60 }, (_, i) => row(String(i), `Night ${i}`, "2027-01-05")), []), 20).length === 20, "and no more than it can swipe through");

// Which events a reply is about.
const event = (title: string, venue: string) => ({ title, venue, venue_id: venue, dates: ["Thu 31 Dec"], starts: "22:00", price: "GHS 200 per person" });
const found = cardCandidates("search_events", {
  events: [event("iMullar SoundSystem: Amapiano Underground", "Front/Back"), event("AYA Mirrorball New Year's Eve Party", "Aya Restaurant"), event("New Year's Eve '26", "Aya Restaurant")],
  activities: [event("Cocktail Class - Beach House", "Beach House")],
});
const cardsFor = (text: string, whole = false) => namedIn(text, found, whole).map((c) => (c.kind === "event" ? c.title : c.kind)).join(", ");
check(cardsFor("**iMullar SoundSystem: Amapiano Underground** is the one.") === "iMullar SoundSystem: Amapiano Underground", "an event named by its title");
check(cardsFor("**Front/Back** in Osu has an Amapiano night from 22:00.") === "iMullar SoundSystem: Amapiano Underground", "and one named by where it is");
check(cardsFor("**Aya Restaurant**'s Mirrorball party is free.") === "AYA Mirrorball New Year's Eve Party", "of two at one place, the one it describes");
check(cardsFor("**Aya Restaurant** has something on.") === "", "and neither when it could be either");
check(namedIn("**Aya Restaurant's Mirrorball Party** is the one to pick.", [...found, ...found]).length === 1, "found by two searches, it is still the one");
check(cardsFor("There are 52, from pottery to cocktail class - beach house sessions.", true) === "" && cardsFor("**Cocktail Class - Beach House** is on Friday.", true) === "Cocktail Class - Beach House", "over a whole list, only what is in bold");
check(namedIn("**Front/Back** is open until 2am.", [...found, ...cardCandidates("get_venue", { found: true, id: "Front/Back", name: "Front/Back" })]).map((c) => c.kind).join() === "venue", "a place that was looked up for itself stays a place");

console.log(failed ? `${failed} wrong` : "all right");
process.exit(failed ? 1 : 0);
