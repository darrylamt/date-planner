/**
 * What cannot be sent to a group, or be its name.
 *
 * Apple's guideline 1.2 asks for a filter on anything people post. A review
 * has a strict one (reviews.ts), because strangers read reviews. A group is
 * friends talking, and friends swear at each other, so ordinary swearing,
 * phone numbers and links all pass here. Stopped: slurs, telling somebody to
 * kill themselves, threats of rape, and anything sexual about a child.
 *
 * A list of words and nothing cleverer, on purpose: nobody's private messages
 * are sent to an AI to be judged. What it misses, a person reports.
 */
const SLURS = [
  "n[i1!]gg[e3]rs?",
  "f[a4]gg?[o0]ts?",
  "k[i1]kes?",
  "ch[i1]nks?(?! in)",
  "g[o0]{2}ks?",
  "wetbacks?",
  "p[a4]k[i1]s?",
  "tr[a4]nn(?:y|ies)",
  // Twi: slurs for gay men, and for people from the north.
  "k(?:o|wa)?w?(?:jo|dwo) besia",
  "trumu ?trumu",
  "pepe(?:ni|fuo|fo[o]?)",
];

/*
 * About a child, and only where the words can mean nothing else. The first
 * list looked for any word like "sexy" near any word like "kids", and it
 * stopped "baby, you look sexy", "a 12 year old scotch" and a parent planning
 * drinks after bedtime (tried 26 Dec 2026).
 */
const CHILD = "(?:child(?:ren)?|minors?|preteens?|toddlers?|little (?:girl|boy)s?|school ?(?:girl|boy)s?|under ?age (?:girl|boy|kid)s?|(?:[1-9]|1[0-7])[ -]?(?:yr|year)s?[ -]?olds?)";
const ABOUT_A_CHILD = [
  "\\b(?:child(?:ren)?|kiddie|kiddy|kids?|under ?age|preteen|toddler|minor)s? ?porn\\b",
  `\\b(?:porn|nudes|(?:nude|naked|sexy) (?:pics?|pictures?|photos?|videos?|vids?)) (?:of|with) (?:\\w+ ){0,3}?${CHILD}\\b`,
  `\\bsex with (?:an? |the |that |this |his |her |my |your )?(?:\\w+ )?${CHILD}\\b`,
];

const STOPPED: { why: string; words: RegExp }[] = [
  { why: "a slur", words: new RegExp(`\\b(?:${SLURS.join("|")})\\b`, "i") },
  { why: "telling somebody to hurt themselves", words: /\b(?:kys|kill (?:yourself|urself|yourselves)|(?:go )?hang (?:yourself|urself))\b/i },
  { why: "a threat", words: /\b(?:will|gonna|going to|should|want to|wanna|let'?s|i'?ll|we'?ll) (?:\w+ )?rape\b/i },
  { why: "something sexual about a child", words: new RegExp(ABOUT_A_CHILD.join("|"), "i") },
];

/** Why these words cannot go, or null when they can. */
export function stoppedFor(text: string): string | null {
  // Accents and doubled spaces aside, so the obvious ways round it are not ways round it.
  const plain = text.normalize("NFKD").replace(/[\u0300-\u036f\u200b-\u200d\u2060\ufeff]/g, "").replace(/\s+/g, " ");
  return STOPPED.find((s) => s.words.test(plain))?.why ?? null;
}
