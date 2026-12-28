import type { Occasion, PlanInputs } from "./types";

/**
 * How a shared plan introduces itself to whoever opens the link.
 *
 * The card was written once, for a couple, and every occasion inherited it: a
 * graduation and a solo day both arrived as an evening for two. The plan is
 * the same data, but the thing being said about it is not, and a birthday that
 * opens like a date night reads as a mistake by the person who sent it.
 *
 * Copy only, and web only. Every figure on the page still comes from the
 * itinerary. Of what the planner typed about the occasion, only what is meant
 * for a guest is repeated here: the name, the age, the good news. What a solo
 * day is for, or what the family has to plan around, stays with whoever typed it.
 */
export interface OccasionCard {
  /** The headline: "An evening for two", "Ama’s birthday". */
  title: string;
  /** One line to the person opening the link, who is rarely the one who made the plan. */
  invitation: string;
  /** What the page ends on, after the last stop. */
  closing: string;
  /** Opens with confetti: a birthday, a graduation, good news. */
  festive: boolean;
}

/** Text typed in lower case that is about to start a sentence, without the full stop it may have brought. */
function sentence(text: string): string {
  const t = text.trim().replace(/[.\s]+$/, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
}

const NUMBERS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const inWords = (n: number) => NUMBERS[n] ?? String(n);

/** @param startsAt minutes past midnight of the first stop; an evening when it is not known. */
export function occasionCard(inputs: Pick<PlanInputs, "occasion" | "partySize" | "occasionDetail">, startsAt: number | null = null): OccasionCard {
  const size = Math.max(1, inputs.partySize ?? 2);
  const detail = inputs.occasionDetail ?? {};
  const typed = (key: string) => (detail[key] ?? "").trim();
  const span = startsAt == null || (startsAt >= 15 * 60 && startsAt < 20 * 60 + 30) ? "evening" : startsAt >= 5 * 60 && startsAt < 15 * 60 ? "day" : "night";
  const aSpan = span === "evening" ? "An evening" : `A ${span}`;
  const who = typed("celebrant").slice(0, 40);
  const years = Number(/\d+/.exec(typed("years"))?.[0] ?? 0);
  const age = Number(/^\d+$/.exec(typed("age"))?.[0] ?? 0);

  const cards: Record<Occasion, OccasionCard> = {
    first_date: {
      title: "A first date",
      invitation: "Somewhere easy to talk, with room to leave early or stay late.",
      closing: "No pressure on any of it. The plan is a suggestion, not a schedule.",
      festive: false,
    },
    date_night: {
      title: `${aSpan}${span === "night" ? " out" : ""} for ${inWords(size)}`,
      invitation: `${aSpan} already worked out, so ${size === 1 ? "you don’t have to" : `${size === 2 ? "neither" : "none"} of you has to`}.`,
      closing: size === 1 ? "All of it picked with you in mind." : `All of it picked with the ${inWords(size)} of you in mind.`,
      festive: false,
    },
    anniversary: {
      title: years > 0 && years < 90 ? `${sentence(inWords(years))} year${years === 1 ? "" : "s"}` : "An anniversary",
      invitation: typed("tradition") ? `Built around ${typed("tradition").replace(/[.…\s]+$/, "")}.` : `The same ${span} you would have chosen, without having to choose it.`,
      closing: "Here’s to the next one.",
      festive: true,
    },
    birthday: {
      title: who ? `${who}’s birthday` : "A birthday",
      invitation: `${aSpan} built around ${who || "the birthday"}.`,
      closing: age > 0 && age <= 110 ? `${age}, and marked properly.` : "Marked properly, rather than squeezed in after work.",
      festive: true,
    },
    graduation: {
      title: who && !/^(you|me|myself)$/i.test(who) ? `${who}’s graduation` : "A graduation",
      invitation: typed("programme") ? `${sentence(typed("programme"))}, finished. This is the ${span} for it.` : "Finished, and worth more than a message saying congratulations.",
      closing: "Earned, every bit of it.",
      festive: true,
    },
    celebration: {
      title: "A celebration",
      invitation: typed("reason") ? `For ${typed("reason").replace(/[.…\s]+$/, "")}.` : "For the good news, whatever shape it took.",
      closing: "Some things deserve more than a text about them.",
      festive: true,
    },
    friend_outing: {
      title: size > 2 ? `${aSpan} out for ${inWords(size)}` : `${aSpan} with friends`,
      // "you two" reads like a couple.
      invitation: `Somewhere good, sorted out in advance, for ${size > 2 ? `all ${inWords(size)} of you` : "the both of you"}.`,
      closing: `No candles, no speeches. Just a decent ${span} out.`,
      festive: false,
    },
    solo_day: {
      title: `${aSpan} to yourself`,
      invitation: `${aSpan} off from deciding where to go.`,
      closing: "Yours, entirely.",
      festive: false,
    },
    /*
     * The one that is not being celebrated. Every card above is warm at
     * somebody, which is right for an anniversary and wrong for a meeting: it
     * stays plain, and says what was arranged.
     */
    business_meeting: {
      title: size === 1 ? "A meeting" : `A meeting for ${inWords(size)}`,
      invitation: `${typed("purpose") ? `${sentence(typed("purpose"))}. ` : ""}One place, quiet enough to hear each other, and no rush to move on.`,
      closing: "That’s everything. Nothing else to arrange.",
      festive: false,
    },
    family_day: {
      title: "A family day out",
      invitation: "Something to do first, and somewhere to eat when everyone has had enough.",
      closing: size > 1 ? `Worked out for all ${inWords(size)} of you, with the rides already counted.` : "Worked out from door to door.",
      festive: false,
    },
  };

  return cards[inputs.occasion] ?? cards.date_night;
}
