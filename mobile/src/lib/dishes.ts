/**
 * GENERATED, do not edit. Mirrored from src/lib/dishes.ts.
 *
 * Run `npm run mirror` after changing the web copy.
 */
import { fold } from "./fold";

/**
 * What somebody feels like, and how menus write it (27 Dec 2026).
 *
 * The app's Venues list could be asked for a cuisine, which a third of the places have, and not for jollof, which is on
 * a hundred menus we hold. These are the dishes it offers as a filter, and the words its search knows a place by.
 *
 * Each word counts where a word on the menu begins with it: "burger" is in "beef burgers" and not in "cheeseburger",
 * which is there by itself. One of four letters or fewer has to be the whole word, give or take an s, or "maki" is in
 * "pottery making". A slash is another way of writing the same thing. Mirrored to mobile/src/lib.
 */
export interface Dish {
  id: string;
  label: string;
  words: string[];
  /** What all of it is called, where one word will do: somebody after pasta will take a carbonara. */
  called?: string;
}

const dish = (id: string, label: string, words: string, called?: string): Dish => ({ id, label, words: words.split(", "), called });

export const DISHES: Dish[] = [
  dish("jollof", "Jollof", "jollof"),
  dish("waakye", "Waakye", "waakye/wakye"),
  dish("banku", "Banku and fufu", "banku, fufu, kenkey, omo tuo/omotuo/rice ball, tuo zaafi, ampesi"),
  dish("tilapia", "Tilapia", "tilapia"),
  dish("kebabs", "Suya and kebabs", "suya, kebab/khebab/kabab/chinchinga", "kebab"),
  dish("wings", "Wings", "wing/wings"),
  dish("burgers", "Burgers", "burger, cheeseburger, hamburger", "burger"),
  dish("pizza", "Pizza", "pizza, calzone, pepperoni", "pizza"),
  dish("pasta", "Pasta", "pasta, spaghetti, penne, linguine/linguini, fettuccine/fettucine/fettucini, tagliatelle, lasagne/lasagna, ravioli, gnocchi, carbonara, bolognese/bolognaise", "pasta"),
  dish("steak", "Steak", "steak, sirloin, ribeye/rib eye, tomahawk, t bone", "steak"),
  dish("seafood", "Seafood", "seafood, prawn, shrimp, calamari, squid, lobster, octopus, crab, oyster, mussel", "seafood"),
  dish("sushi", "Sushi", "sushi, sashimi, nigiri, maki, california roll", "sushi"),
  dish("noodles", "Noodles", "noodle, ramen, pad thai, chow mein, lo mein, udon", "noodle"),
  dish("curry", "Curry", "curry/curries, biryani, tikka, butter chicken, korma", "curry"),
  dish("shawarma", "Shawarma", "shawarma"),
  dish("tacos", "Tacos and quesadillas", "taco, quesadilla, burrito, fajita"),
  dish("sandwiches", "Sandwiches and wraps", "sandwich, panini, wrap"),
  dish("salads", "Salads", "salad"),
  dish("vegetarian", "Vegetarian dishes", "vegetarian, vegan, veggie", "vegetarian"),
  dish("breakfast", "Breakfast", "breakfast, brunch, omelette/omelet, french toast, eggs benedict", "breakfast"),
  dish("pancakes", "Pancakes and waffles", "pancake, waffle, crepe"),
  dish("icecream", "Ice cream", "ice cream/icecream, gelato, sundae, sorbet", "ice cream"),
  dish("cake", "Cake", "cake, cheesecake, cupcake, brownie, tiramisu", "cake"),
  dish("coffee", "Coffee", "coffee, cappuccino, latte, americano, flat white", "coffee"),
  dish("smoothies", "Smoothies and shakes", "smoothie, milkshake/milk shake"),
  dish("cocktails", "Cocktails", "cocktails, mojito, margarita, daiquiri, negroni, cosmopolitan, pina colada, long island, old fashioned, aperol spritz, sangria", "cocktail"),
  dish("wine", "Wine", "wine, chardonnay, sauvignon, merlot, shiraz, pinot, malbec", "wine"),
  dish("shisha", "Shisha", "shisha/hookah"),
];

/** On menus and searched for, and not worth a filter of their own. */
const ALSO =
  "fried rice, kelewele, plantain, red red, light soup, palm nut, groundnut soup, okro/okra, egusi, kontomire, palava, eba, samosa, spring roll, dumpling, gyoza, dim sum, wonton, tempura, falafel, hummus, mezze, nachos, paella, hot dog, soup, salmon, lamb chops, ribs/pork rib/beef rib, goat, guinea fowl, snail, croissant, doughnut/donut, bofrot, matcha, hot chocolate, tea, boba/bubble tea, mocktail, champagne, prosecco, beer, cider, palm wine/palmwine, sobolo".split(
    ", "
  );

/** What is paid for by the go, where that is what is sold. (Not "horse" or "boat": White Horse is a whisky, and there is a plantain boat.) */
const DOING =
  "bowling, laser tag, go kart/karting, paintball, kayak/kayaking, swimming/swim, quad bike/quad biking/atv, horse riding/horse ride, zipline/zip line/zip lining/ziplining, archery, trampoline, arcade, pottery/clay modeling/clay modelling, karaoke, padel, mini golf".split(
    ", "
  );

/** A spa has a coffee scrub and a body wrap, and neither is lunch. */
const TREATMENTS = "massage, facial, manicure, pedicure, hammam, sauna, steam, scrub, body wrap, hot stone, deep tissue, waxing".split(", ");

/** What else a place is known for, where its description says so. */
const KNOWN_FOR =
  "hiking/hike/hikes, waterfall, swimming, swimming pool/pool, pool table/billiards/snooker, karaoke, live music/live band, jazz, highlife, dj, nightclub, rooftop, sea view/ocean view, garden, terrace, outdoor, sunset, buffet, games/game night/board games, horse riding, boat, canoe, kayaking, camping, picnic, zipline/ziplining, canopy walk, wildlife/safari, museum, castle, lake, river, mountain, lagoon, golf, tennis, football, gym, massage, pottery, painting, sculpture, cinema, bowling, laser tag, arcade, trampoline, padel, sports".split(
    ", "
  );

/** A line of a menu as plain words, with the ones that mean something else put right. A virgin mojito is not a cocktail to somebody looking for one. */
function plain(s: string): string {
  const said = ` ${fold(s).split(/[^a-z0-9]+/).filter(Boolean).join(" ")} `;
  if (/ (virgin|mocktails?|non alcoholic|alcohol free) /.test(said)) return " mocktail ";
  return (said.includes(" pizza") ? said.replace(" margarita ", " ") : said)
    .replace(/ sushi crepe/g, " crepe")
    .replace(/ palm wine/g, " palmwine")
    .replace(/ pool (tables?|lounge) /g, " billiards ");
}

const says = (all: string, form: string) => (form.length > 4 ? all.includes(` ${form}`) : all.includes(` ${form} `) || all.includes(` ${form}s `));

/** The words found, every way each is written, for a search to look through. */
function found(lines: string[], words: string[]): string {
  // A stop between them, or "vanilla ice" and "cream soda" make an ice cream.
  const all = lines.map(plain).join(".");
  return [...new Set(words.filter((w) => w.split("/").some((form) => says(all, form))).flatMap((w) => w.split("/")))].join(", ");
}

/**
 * What of all this is served, by the menu or, where we hold none, by the place's own account of itself: "offering sea
 * views, pizza, burgers and jollof".
 */
export const onMenu = (type: string, names: string[], description: string | null): string =>
  found([...names, description ?? ""], type === "wellness" ? TREATMENTS : [...DISHES.flatMap((d) => d.words), ...ALSO, ...DOING]);

export const knownFor = (description: string | null): string => (description ? found([description], KNOWN_FOR) : "");

/** Which of the dishes a place serves, from what onMenu said of it. */
export function dishesOf(said: string | undefined): Dish[] {
  if (!said) return [];
  const has = new Set(said.split(", "));
  return DISHES.filter((d) => d.words.some((w) => has.has(w.split("/")[0])));
}
