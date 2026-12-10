import type { SymbolViewProps } from "expo-symbols";

/*
 * Day-trip guides, featured at the top of Trips (owner, 10 Dec 2026: "it
 * could be a featured banner in the trips section").
 *
 * The first is Lomé, from the owner's own trip in December 2026: every price
 * here is what they paid or were asked, and the way there is the way they
 * went. Anything that is advice rather than their experience says so.
 *
 * Photos are hotlinked from Wikimedia Commons under the licence each credit
 * names (owner's rule: the venue's own pictures or free licences, credited).
 * Map buttons open Google Maps, which knows Lomé far better than Apple Maps.
 */

type Icon = SymbolViewProps["name"];

export type GuidePhoto = { uri: string; credit: string };
export type GuideLink = { label: string; icon: Icon; url: string | { ios: string; other: string } };
export type Money = { ghs?: number; cfa?: number };
export type GuideStep = {
  icon: Icon;
  title: string;
  /** Roughly when, as advice: the owner's trip did not keep a clock. */
  when: string;
  body: string;
  cost?: string;
  tip?: string;
  photo?: GuidePhoto;
  links?: GuideLink[];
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
  /** Whole-day route for Google Maps: the stops in order, as Google finds them. */
  route: string[];
  budget: { label: string; first: Money | null; again: Money | null }[];
  /** Cedis per CFA franc, and when it was read. */
  rate: { ghsPerCfa: number; asOf: string };
  pricesFrom: string;
  phrases: { group: string; items: Phrase[] }[];
  /** Ewe, spoken on both sides of the border. */
  local: { language: string; items: Phrase[] };
  sources: { label: string; url: string }[];
};

/** A place on Google Maps, found by name. */
export const mapsSearch = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;

/** The day's stops as one route on Google Maps. */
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
  chips: ["Passport + Ghana Card", "Cash in CFA", "French spoken", "From about GHS 575"],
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
      icon: "car.fill",
      title: "Sedan to Aflao",
      when: "Leave early, about 5:30",
      body: "Shared sedans leave from Kinbu Secondary School in Tudu, Accra, for the border at Aflao.",
      cost: "GHS 200",
      links: [{ label: "Map", icon: "map.fill", url: mapsSearch("Kinbu Senior High Technical School, Tudu, Accra") }],
    },
    {
      icon: "person.text.rectangle.fill",
      title: "Cross at Aflao",
      when: "Morning",
      body: "Ghana side: passport, Ghana Card and yellow fever card. Togo side: passport and yellow fever card. You'll likely be asked for about 5,000 CFA on your first visit and about 2,000 CFA after that; it's negotiable.",
      cost: "5,000 CFA first time, 2,000 after",
      photo: {
        uri: commons("9/97/Aflao_Ghana_Togo_Border.jpg/1280px-Aflao_Ghana_Togo_Border.jpg"),
        credit: "Photo: Enock4seth, CC BY-SA 4.0, via Wikimedia Commons",
      },
      links: [{ label: "Map", icon: "map.fill", url: mapsSearch("Aflao border, Ghana Togo") }],
    },
    {
      icon: "simcard.fill",
      title: "A SIM, then Gozem",
      when: "Right after the border",
      body: "Just outside the Togo checks you can buy a SIM with data already on it. An eSIM takes longer. Then get Gozem, Lomé's ride app: a car costs most, a tricycle less, and a moto least.",
      cost: "1,500 CFA",
      tip: "Gozem fixes the price in the app. On a street moto, agree the price before you get on.",
      links: [{ label: "Get Gozem", icon: "arrow.down.app.fill", url: { ios: "https://apps.apple.com/app/id1441247963", other: "https://gozem.co" } }],
    },
    {
      icon: "building.columns.fill",
      title: "Palais de Lomé",
      when: "Late morning",
      body: "The old colonial governor's palace, opened as an arts centre in 2019: exhibitions, and big gardens by the sea. A moto from the border is about 500 CFA or less.",
      cost: "3,000 CFA gate",
      photo: {
        uri: commons("0/01/Palais_de_Lom%C3%A9_-_elewacja_po%C5%82udniowa.jpg/1280px-Palais_de_Lom%C3%A9_-_elewacja_po%C5%82udniowa.jpg"),
        credit: "Photo: Nero2022, CC BY-SA 4.0, via Wikimedia Commons",
      },
      links: [{ label: "Map", icon: "map.fill", url: mapsSearch("Palais de Lomé, Togo") }],
    },
    {
      icon: "fork.knife",
      title: "Lunch",
      when: "Midday",
      body: "Try akoumé (corn dough) with gboma dessi, a spinach stew, or fufu with peanut soup. Ask: \"C'est combien ?\" before you sit.",
    },
    {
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
      links: [{ label: "Map", icon: "map.fill", url: mapsSearch("Grand Marché de Lomé") }],
    },
    {
      icon: "beach.umbrella.fill",
      title: "Marcelo Beach",
      when: "Late afternoon",
      body: "Free to walk onto. It's at Baguida, east along the coast, so leave time for the ride back west to the border.",
      cost: "Free",
      photo: {
        uri: commons("2/20/Plage_de_Lom%C3%A9_%28La_paix%29.jpg/1280px-Plage_de_Lom%C3%A9_%28La_paix%29.jpg"),
        credit: "Lomé's beach. Photo: Akouete, CC BY-SA 4.0, via Wikimedia Commons",
      },
      links: [{ label: "Map", icon: "map.fill", url: mapsSearch("Marcelo Beach Club, Baguida, Lomé") }],
    },
    {
      icon: "arrow.uturn.backward",
      title: "Back to Accra",
      when: "Evening",
      body: "Budget about 2,000 CFA for leaving Togo. Sedans from Aflao back to Accra are GHS 170. Check when the last one leaves before you head to the beach.",
      cost: "2,000 CFA + GHS 170",
    },
  ],
  route: ["Aflao border, Ghana Togo", "Palais de Lomé, Togo", "Grand Marché de Lomé", "Marcelo Beach Club, Baguida, Lomé", "Aflao border, Ghana Togo"],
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
        { text: "Vous parlez anglais\u00A0?", say: "voo par-lay ahn-GLEH", means: "Do you speak English?" },
        { text: "Je ne parle pas français", say: "zhuh nuh parl pah frahn-SEH", means: "I don't speak French" },
      ],
    },
    {
      group: "Money and the market",
      items: [
        { text: "C'est combien\u00A0?", say: "seh kom-BYAN", means: "How much is it?" },
        { text: "C'est trop cher", say: "seh troh SHAIR", means: "It's too expensive" },
        { text: "Vous pouvez baisser\u00A0?", say: "voo poo-vay beh-SAY", means: "Can you bring the price down?" },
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
        { text: "Où est …\u00A0?", say: "oo EH", means: "Where is …?" },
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
    { label: "Photos: Wikimedia Commons", url: "https://commons.wikimedia.org/wiki/Category:Lomé" },
  ],
};

export const GUIDES: Record<string, Guide> = { lome: LOME };

/** The guide on the Trips banner. */
export const FEATURED_GUIDE = LOME;

/** "≈ GHS 98" for an amount in CFA, or the cedi amount itself. */
export function ghsOf(m: Money, rate: number): number {
  return (m.ghs ?? 0) + Math.round((m.cfa ?? 0) * rate);
}

export function moneyText(m: Money): string {
  return m.cfa != null ? `${m.cfa.toLocaleString("en-US")} CFA` : `GHS ${m.ghs!.toLocaleString("en-US")}`;
}
