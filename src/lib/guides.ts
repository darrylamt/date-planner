/*
 * COPY of mobile/src/lib/guides.ts for the website's public guide pages
 * (owner, 10 Dec 2026: make the Togo trip a public page). The only change
 * is the icon type: SF Symbol names are plain strings here. Edit the app's
 * copy, then re-copy (see scripts/copy-guides.py).
 */

/*
 * Day-trip guides, featured at the top of Trips (owner, 10 Dec 2026: "it
 * could be a featured banner in the trips section").
 *
 * The first is Lomé, from the owner's own trip in December 2026: every price
 * in the day is what they paid or were asked, and the way there is the way
 * they went. Anything that is advice rather than their experience says so.
 *
 * The extras are stops the owner did not make, offered as "add to your day"
 * (owner: "i dont know how we will offer the 4 places... figure something
 * out"). Their prices come from other visitors and say so.
 *
 * Photos are hotlinked from Wikimedia Commons under the licence each credit
 * names (owner's rule: the venue's own pictures or free licences, credited).
 * Map buttons open Google Maps, which knows Lomé far better than Apple Maps.
 */

type Icon = string;

export type GuidePhoto = { uri: string; credit: string };
export type GuideLink = { label: string; icon: Icon; url: string | { ios: string; other: string } };
export type Money = { ghs?: number; cfa?: number };
export type GuideStep = {
  id: string;
  icon: Icon;
  title: string;
  /** Roughly when, as advice: the owner's trip did not keep a clock. */
  when: string;
  body: string;
  cost?: string;
  tip?: string;
  photo?: GuidePhoto;
  /** Where it is, as Google Maps finds it: draws a Map button. */
  place?: string;
  /** Part of the whole-day route in Google Maps (the Togo side). */
  onRoute?: boolean;
  links?: GuideLink[];
};
/** A stop the reader can add to the day. */
export type GuideExtra = GuideStep & {
  /** The step it comes after. */
  after: string;
  /** The step it takes the place of, if it is a swap rather than an add. */
  replaces?: string;
  /** The card's one line. */
  pitch: string;
  /** How much longer the day gets. */
  adds: string;
  /** Its row in the cost table, in both columns. */
  budget?: { label: string; money: Money };
  /** Where its price comes from, since it was not on our trip. */
  priceFrom: string;
};
export type Phrase = { text: string; say: string; means: string };
export type Guide = {
  slug: string;
  title: string;
  kicker: string;
  /** The banner's one line. */
  teaser: string;
  blurb: string;
  hero: GuidePhoto;
  chips: string[];
  before: { icon: Icon; title: string; body: string }[];
  steps: GuideStep[];
  extras: GuideExtra[];
  /** Where the Google Maps route starts and ends. */
  routeEnds: string;
  budget: { label: string; first: Money | null; again: Money | null }[];
  /** Cedis per CFA franc, and when it was read. */
  rate: { ghsPerCfa: number; asOf: string };
  pricesFrom: string;
  phrases: { group: string; items: Phrase[] }[];
  /** Ewe, spoken on both sides of the border. */
  local: { language: string; items: Phrase[] };
  sources: { label: string; url: string }[];
  /** What a share says before the link. */
  share: string;
};

/** A place on Google Maps, found by name. */
export const mapsSearch = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

/** Stops in order as one route on Google Maps. */
export const mapsRoute = (stops: string[]) => {
  const [origin, ...rest] = stops;
  const destination = rest.pop() ?? origin;
  const waypoints = rest.length ? `&waypoints=${encodeURIComponent(rest.join("|"))}` : "";
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}${waypoints}`;
};

const commons = (path: string) => `https://thumb.wikimedia.org/wikipedia/commons/thumb/${path}`;

const LOME: Guide = {
  slug: "lome",
  title: "Lomé in a day",
  kicker: "Day trip to Togo",
  teaser: "Another country and back, from about GHS 575",
  blurb:
    "The border at Aflao opens straight into Lomé, so once you're through, the palace, the big market and the beach are short moto rides apart. Leave Accra early and you're home the same night.",
  hero: {
    uri: commons("a/ac/Lome_Beach_Togo_1.jpg/1280px-Lome_Beach_Togo_1.jpg"),
    credit: "Photo: Philip Nalangan, CC BY 4.0, via Wikimedia Commons",
  },
  chips: ["3 h 30 min each way", "Passport + Ghana Card", "Cash in CFA", "French spoken", "From about GHS 575"],
  before: [
    {
      icon: "person.text.rectangle.fill",
      title: "Passport and Ghana Card",
      body: "Both sides ask for them. Bring the passport even if you have a Ghana Card: the Togo side asks for it.",
    },
    {
      icon: "cross.case.fill",
      title: "Yellow fever card",
      body: "Checked on both sides. You can get one at the border for GHS 100, but the jab at a clinic beforehand is the real protection, and one dose covers you for life.",
    },
    {
      icon: "banknote.fill",
      title: "CFA francs in small notes",
      body: "Change cedis at Aflao before you cross. Ghana mobile money does not work in Togo, and motos and stalls want small notes.",
    },
    {
      icon: "character.bubble.fill",
      title: "A little French",
      body: "Download French in Google Translate for offline use, and keep the phrases below handy.",
    },
  ],
  steps: [
    {
      id: "sedan",
      icon: "car.fill",
      title: "Sedan to Aflao",
      when: "Leave early, about 5:30",
      body: "Shared sedans leave from Kinbu Secondary School in Tudu, Accra, for the border at Aflao. The ride is about 3 h 30 min.",
      cost: "GHS 200",
      place: "Kinbu Senior High Technical School, Tudu, Accra",
    },
    {
      id: "border",
      icon: "person.text.rectangle.fill",
      title: "Cross at Aflao",
      when: "About 9:00",
      body: "Ghana side: passport, Ghana Card and yellow fever card. Togo side: passport and yellow fever card. You'll likely be asked for about 5,000 CFA on your first visit and about 2,000 CFA after that; it's negotiable.",
      cost: "5,000 CFA first time, 2,000 after",
      photo: {
        uri: commons("9/97/Aflao_Ghana_Togo_Border.jpg/1280px-Aflao_Ghana_Togo_Border.jpg"),
        credit: "Photo: Enock4seth, CC BY-SA 4.0, via Wikimedia Commons",
      },
      place: "Aflao border, Ghana Togo",
    },
    {
      id: "sim",
      icon: "simcard.fill",
      title: "A SIM, then Gozem",
      when: "Right after the border",
      body: "Just outside the Togo checks you can buy a SIM with data already on it. An eSIM takes longer. Then get Gozem, Lomé's ride app: a car costs most, a tricycle less, and a moto least.",
      cost: "1,500 CFA",
      tip: "Gozem fixes the price in the app. On a street moto, agree the price before you get on.",
      links: [{ label: "Get Gozem", icon: "arrow.down.app.fill", url: { ios: "https://apps.apple.com/app/id1441247963", other: "https://gozem.co" } }],
    },
    {
      id: "palais",
      icon: "building.columns.fill",
      title: "Palais de Lomé",
      when: "Late morning",
      body: "The old colonial governor's palace, opened as an arts centre in 2019: exhibitions, and big gardens by the sea. A moto from the border is about 500 CFA or less.",
      cost: "3,000 CFA gate",
      photo: {
        uri: commons("0/01/Palais_de_Lom%C3%A9_-_elewacja_po%C5%82udniowa.jpg/1280px-Palais_de_Lom%C3%A9_-_elewacja_po%C5%82udniowa.jpg"),
        credit: "Photo: Nero2022, CC BY-SA 4.0, via Wikimedia Commons",
      },
      place: "Palais de Lomé, Togo",
      onRoute: true,
    },
    {
      id: "lunch",
      icon: "fork.knife",
      title: "Lunch",
      when: "Midday",
      body: "Try akoumé (corn dough) with gboma dessi, a spinach stew, or fufu with peanut soup. Ask: \"C'est combien ?\" before you sit.",
    },
    {
      id: "market",
      icon: "bag.fill",
      title: "Grand Marché",
      when: "Afternoon",
      body: "Lomé's big market, under the cathedral's twin spires: dresses, wax prints and fabric. Bargain in French, and keep your phone close.",
      photo: {
        uri: commons(
          "e/e4/Lom%C3%A9_Grand_March%C3%A9_with_the_Cath%C3%A9drale_du_Sacr%C3%A9_Coeur_%2833592985581%29.jpg/1280px-Lom%C3%A9_Grand_March%C3%A9_with_the_Cath%C3%A9drale_du_Sacr%C3%A9_Coeur_%2833592985581%29.jpg"
        ),
        credit: "Photo: Dan Sloan, CC BY-SA 2.0, via Wikimedia Commons",
      },
      place: "Grand Marché de Lomé",
      onRoute: true,
    },
    {
      id: "beach",
      icon: "beach.umbrella.fill",
      title: "Marcelo Beach",
      when: "Late afternoon",
      body: "Free to walk onto, at Baguida, east along the coast. The border is open till very late, so you can stay for the sunset.",
      cost: "Free",
      photo: {
        uri: commons("2/20/Plage_de_Lom%C3%A9_%28La_paix%29.jpg/1280px-Plage_de_Lom%C3%A9_%28La_paix%29.jpg"),
        credit: "Lomé's beach. Photo: Akouete, CC BY-SA 4.0, via Wikimedia Commons",
      },
      place: "Marcelo Beach Club, Baguida, Lomé",
      onRoute: true,
    },
    {
      id: "home",
      icon: "arrow.uturn.backward",
      title: "Back to Accra",
      when: "Evening",
      body: "Budget about 2,000 CFA for leaving Togo. There's always a ride from Aflao back to Accra: sedans cost the most, GHS 170, but they fill up fastest and are a bit more comfortable. About 3 h 30 min, like the way there.",
      cost: "2,000 CFA + GHS 170",
    },
  ],
  extras: [
    {
      id: "monument",
      after: "palais",
      icon: "flag.fill",
      title: "Independence Monument",
      when: "After the palace",
      pitch: "A quick, free photo stop in the middle of town.",
      body: "Togo's independence monument, on Place de l'Indépendance, a short moto ride from the palace. Free, and five minutes is enough for the photo.",
      adds: "About 20 min",
      cost: "Free",
      photo: {
        uri: commons("a/a8/Monument_de_l%27Ind%C3%A9pendance.jpg/1280px-Monument_de_l%27Ind%C3%A9pendance.jpg"),
        credit: "Photo: Dogan100, CC0, via Wikimedia Commons",
      },
      place: "Monument de l'Indépendance, Lomé",
      onRoute: true,
      priceFrom: "Free to see from the square.",
    },
    {
      id: "cathedral",
      after: "market",
      icon: "building.fill",
      title: "Sacré-Cœur Cathedral",
      when: "With the market",
      pitch: "The twin spires over the market. Free to look round.",
      body: "The red-and-white cathedral beside the Grand Marché, built by German missionaries in the early 1900s. It's next door to the market, so it costs you minutes, not a ride.",
      adds: "About 15 min",
      cost: "Free",
      tip: "Cover your shoulders and knees to go in, and keep quiet if a mass is on.",
      photo: {
        uri: commons(
          "f/fb/Cath%C3%A9drale_du_Sacr%C3%A9-C%C5%93ur_de_J%C3%A9sus_de_Lom%C3%A9_19.jpg/1280px-Cath%C3%A9drale_du_Sacr%C3%A9-C%C5%93ur_de_J%C3%A9sus_de_Lom%C3%A9_19.jpg"
        ),
        credit: "Photo: Alfrednadjere, CC BY-SA 4.0, via Wikimedia Commons",
      },
      place: "Cathédrale du Sacré-Cœur de Lomé",
      priceFrom: "Free when the doors are open.",
    },
    {
      id: "akodessewa",
      after: "market",
      icon: "leaf.fill",
      title: "Akodessewa fetish market",
      when: "On the way east",
      pitch: "Lomé's vodun market: charms, remedies and dried animal parts, with a guide.",
      body: "About 15 minutes from the centre, on the way east. A guide takes you round the stalls of remedies and charms, dried animal parts included, and explains what each is for. Not for everyone, so decide before you go.",
      adds: "About 1 h",
      cost: "About 3,000 CFA, photos 2,000 more",
      budget: { label: "Akodessewa, with a guide", money: { cfa: 3000 } },
      tip: "The entry pays for the guide, who you need. Taking photos is about 2,000 CFA more: agree the whole price before you start.",
      photo: {
        uri: commons("5/5e/Akodessewa_Fetish_Market.jpg/1280px-Akodessewa_Fetish_Market.jpg"),
        credit: "Photo: Francisco Anzola, CC BY 2.0, via Wikimedia Commons",
      },
      place: "Akodessewa Fetish Market, Lomé",
      onRoute: true,
      priceFrom: "Price from a travel guide updated March 2025, not our trip.",
    },
    {
      id: "lake",
      after: "market",
      replaces: "beach",
      icon: "sailboat.fill",
      title: "Lake Togo and Togoville",
      when: "Instead of the beach",
      pitch: "Swap the beach for a pirogue across Lake Togo to the old town on the far shore.",
      body: "Ride east to Agbodrafo, about 30 km past Lomé, and take a pirogue across the lake to Togoville, where Togo's treaty with Germany was signed in 1884. It's further than the beach, so it takes the beach's place.",
      adds: "About 2 h more than the beach",
      cost: "Pirogue about 600 to 1,200 CFA, both ways",
      budget: { label: "Pirogue to Togoville", money: { cfa: 1200 } },
      tip: "Agree the boat price before you get in, and ask if it's both ways. Gozem shows the fare for the ride out before you book; it isn't in the table.",
      photo: {
        uri: commons("b/ba/Togoville_sunset1.jpg/1280px-Togoville_sunset1.jpg"),
        credit: "Lake Togo. Photo: David Bacon, CC BY 2.0, via Wikimedia Commons",
      },
      place: "Agbodrafo, Togo",
      onRoute: true,
      priceFrom: "Boat price from AutoMag, January 2026, not our trip.",
    },
  ],
  routeEnds: "Aflao border, Ghana Togo",
  budget: [
    { label: "Sedan to Aflao", first: { ghs: 200 }, again: { ghs: 200 } },
    { label: "Yellow fever card", first: { ghs: 100 }, again: null },
    { label: "Entering Togo", first: { cfa: 5000 }, again: { cfa: 2000 } },
    { label: "SIM with data", first: { cfa: 1500 }, again: { cfa: 1500 } },
    { label: "Motos, about 4 rides", first: { cfa: 2000 }, again: { cfa: 2000 } },
    { label: "Palais de Lomé", first: { cfa: 3000 }, again: { cfa: 3000 } },
    { label: "Leaving Togo", first: { cfa: 2000 }, again: { cfa: 2000 } },
    { label: "Sedan back to Accra", first: { ghs: 170 }, again: { ghs: 170 } },
  ],
  rate: { ghsPerCfa: 0.0195, asOf: "early December 2026" },
  pricesFrom: "Prices from a Duro trip, December 2026. Food and shopping on top.",
  phrases: [
    {
      group: "Basics",
      items: [
        { text: "Bonjour", say: "bon-ZHOOR", means: "Hello (in the day)" },
        { text: "Bonsoir", say: "bon-SWAHR", means: "Good evening" },
        { text: "S'il vous plaît", say: "seel voo PLEH", means: "Please" },
        { text: "Merci beaucoup", say: "mair-SEE boh-KOO", means: "Thank you very much" },
        { text: "Au revoir", say: "oh ruh-VWAHR", means: "Goodbye" },
        { text: "Oui / Non", say: "wee / nohn", means: "Yes / No" },
        { text: "Excusez-moi", say: "ex-kew-zay MWAH", means: "Excuse me" },
        { text: "Vous parlez anglais ?", say: "voo par-lay ahn-GLEH", means: "Do you speak English?" },
        { text: "Je ne parle pas français", say: "zhuh nuh parl pah frahn-SEH", means: "I don't speak French" },
      ],
    },
    {
      group: "Money and the market",
      items: [
        { text: "C'est combien ?", say: "seh kom-BYAN", means: "How much is it?" },
        { text: "C'est trop cher", say: "seh troh SHAIR", means: "It's too expensive" },
        { text: "Vous pouvez baisser ?", say: "voo poo-vay beh-SAY", means: "Can you bring the price down?" },
        { text: "Je prends ça", say: "zhuh prahn SAH", means: "I'll take it" },
        { text: "Cinq cents francs", say: "sank sahn FRAHN", means: "500 francs" },
        { text: "Mille, deux mille, cinq mille", say: "meel, duh meel, sank meel", means: "1,000, 2,000, 5,000" },
      ],
    },
    {
      group: "Getting around",
      items: [
        { text: "Au Palais de Lomé, s'il vous plaît", say: "oh pa-LAY duh lo-MAY, seel voo PLEH", means: "To the Palais de Lomé, please" },
        { text: "Au grand marché, s'il vous plaît", say: "oh grahn mar-SHAY, seel voo PLEH", means: "To the big market, please" },
        { text: "À la plage", say: "ah lah PLAHZH", means: "To the beach" },
        { text: "À la frontière", say: "ah lah fron-TYAIR", means: "To the border" },
        { text: "Où est … ?", say: "oo EH", means: "Where is …?" },
        { text: "À droite, à gauche, tout droit", say: "ah DRWAHT, ah GOHSH, too DRWAH", means: "Right, left, straight on" },
        { text: "Arrêtez ici", say: "ah-reh-tay ee-SEE", means: "Stop here" },
      ],
    },
    {
      group: "Eating",
      items: [
        { text: "De l'eau, s'il vous plaît", say: "duh LOH, seel voo PLEH", means: "Water, please" },
        { text: "Pas trop pimenté", say: "pah troh pee-mahn-TAY", means: "Not too spicy" },
        { text: "C'est délicieux", say: "seh day-lee-SYUH", means: "It's delicious" },
        { text: "L'addition, s'il vous plaît", say: "lah-dee-SYOHN, seel voo PLEH", means: "The bill, please" },
      ],
    },
  ],
  local: {
    language: "Ewe",
    items: [
      { text: "Akpe", say: "ah-KPEH", means: "Thank you" },
      { text: "Ŋdi", say: "n-DEE", means: "Good morning" },
    ],
  },
  sources: [
    { label: "Palais de Lomé opens as an arts centre (The Art Newspaper, 2019)", url: "https://www.theartnewspaper.com/news/togo-opens-arts-centre-in-former-colonial-palace" },
    { label: "Gozem (App Store)", url: "https://apps.apple.com/app/id1441247963" },
    { label: "Akodessewa market prices (Toone's Travels, March 2025)", url: "https://www.chris-toone.com/blog/akodessawa-voodoo-market-togo" },
    { label: "Togoville and the Lake Togo pirogue (AutoMag, January 2026)", url: "https://automag.tg/2026/01/26/un-week-end-a-togoville-itineraire-patrimoine-et-conseils-pratiques/" },
    { label: "Photos: Wikimedia Commons", url: "https://commons.wikimedia.org/wiki/Category:Lomé" },
  ],
  share: "Lomé in a day: Accra to Togo and back, from about GHS 575. The border, the prices, the maps and the French you'll need, on Duro!",
};

export const GUIDES: Record<string, Guide> = { lome: LOME };

/** The guide on the Trips banner. */
export const FEATURED_GUIDE = LOME;

/** The guide's page on the website, for sharing. */
export const guidePath = (g: Guide) => `/guide/${g.slug}`;

/**
 * The day with the reader's extras in it: each after its step, in the order
 * the guide lists them, and a swap in place of the step it replaces.
 */
export function dayOf(g: Guide, chosen: string[]): { step: GuideStep; extra?: GuideExtra }[] {
  const picked = g.extras.filter((x) => chosen.includes(x.id));
  const gone = new Set(picked.flatMap((x) => (x.replaces ? [x.replaces] : [])));
  return g.steps.flatMap((s) => [
    ...(gone.has(s.id) ? [] : [{ step: s as GuideStep }]),
    ...picked.filter((x) => x.after === s.id && !x.replaces).map((x) => ({ step: x as GuideStep, extra: x })),
    ...picked.filter((x) => x.replaces === s.id).map((x) => ({ step: x as GuideStep, extra: x })),
  ]);
}

/** The Togo side of the day as one Google Maps route, border to border. */
export const routeOf = (g: Guide, day: { step: GuideStep }[]) =>
  mapsRoute([g.routeEnds, ...day.filter((d) => d.step.onRoute && d.step.place).map((d) => d.step.place!), g.routeEnds]);

/** The cost table with the reader's extras added to both columns. */
export function budgetOf(g: Guide, chosen: string[]): { label: string; first: Money | null; again: Money | null; added?: boolean }[] {
  const extra = g.extras.filter((x) => chosen.includes(x.id) && x.budget).map((x) => ({ label: x.budget!.label, first: x.budget!.money, again: x.budget!.money, added: true }));
  return [...g.budget.slice(0, -2), ...extra, ...g.budget.slice(-2)];
}

/** "≈ GHS 98" for an amount in CFA, or the cedi amount itself. */
export function ghsOf(m: Money, rate: number): number {
  return (m.ghs ?? 0) + Math.round((m.cfa ?? 0) * rate);
}

export function moneyText(m: Money): string {
  return m.cfa != null ? `${m.cfa.toLocaleString("en-US")} CFA` : `GHS ${m.ghs!.toLocaleString("en-US")}`;
}
