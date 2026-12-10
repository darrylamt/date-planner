import { createCatalogClient } from "@/lib/supabase/server";
import { chainPath, chainsOf, listedMenus, menuUrl } from "@/lib/menuPage";
import { tidyName } from "@/lib/nudges";
import { APP_STORE_URL } from "@/lib/links";
import { SITE_URL } from "@/lib/site";
import { GUIDES } from "@/lib/guides";

/*
 * /llms.txt (llmstxt.org): a plain map of the site for AI assistants, which
 * already quote the menu pages (owner's Search Console, 10 Dec 2026: AI
 * features led to 210 impressions, all on menu pages). Built once a day.
 */
export const revalidate = 86400;

export async function GET() {
  const menus = await listedMenus(createCatalogClient()).catch(() => []);
  const chains = chainsOf(menus);
  const byArea = new Map<string, typeof menus>();
  for (const m of menus) byArea.set(m.area ?? "Elsewhere", [...(byArea.get(m.area ?? "Elsewhere") ?? []), m]);
  const areas = [...byArea.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));

  const lines = [
    "# Duro!",
    "",
    "> Duro! is an iPhone app that plans outings in Ghana (dates, birthdays, nights out, day trips) stop by stop, from real menus and real prices in Accra and Kumasi. This website publishes those menus and prices, each dated and read from the venue's own menu.",
    "",
    "Prices are in Ghana cedis (GHS, GH₵). Every menu page says the month its prices were last checked; prices can change, so treat them as a guide.",
    "",
    "## Main pages",
    "",
    `- [Menus and prices in Accra, by area](${SITE_URL}/menus): every menu page on the site`,
    `- [Blog](${SITE_URL}/blog): a daily post on where to go in Accra, built from the same catalogue`,
    `- [The app on the App Store](${APP_STORE_URL}): plans a whole outing, with costs and travel`,
    `- [Support](${SITE_URL}/support)`,
    "",
    "## Day trips",
    "",
    ...Object.values(GUIDES).map((g) => `- [${g.title}: ${g.teaser.toLowerCase()}](${SITE_URL}/guide/${g.slug}): the border, every price, the maps and the phrases`),
    "",
  ];
  if (chains.length) {
    lines.push("## Places with more than one branch", "");
    for (const g of chains) lines.push(`- [${g.brand} menu, ${g.branches.length === 2 ? "both" : `all ${g.branches.length}`} branches](${SITE_URL}${chainPath(g.brand)})`);
    lines.push("");
  }
  for (const [area, list] of areas) {
    lines.push(`## Menus in ${area}`, "");
    for (const m of list.sort((a, b) => tidyName(a.name).localeCompare(tidyName(b.name)))) lines.push(`- [${tidyName(m.name)} menu and prices](${menuUrl(m.id, m.name, m.area)})`);
    lines.push("");
  }
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
