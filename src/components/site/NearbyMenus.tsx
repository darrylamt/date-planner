import Link from "next/link";
import { menuList, placeFacts } from "@/lib/listCache";
import { brandOf, menuPath, slugify } from "@/lib/menuPage";
import { tidyName } from "@/lib/tidyName";
import { Fig } from "./Price";

/**
 * Other menus in the same area, the nearest in price first: somewhere else to
 * look for a person choosing, and a way from page to page for Google, which
 * had only the sitemap to go by. Both answers are ones the site already keeps
 * (listCache.ts), so a page costs the database nothing more.
 */
export async function NearbyMenus({ id, name, area, price }: { id: string; name: string; area: string | null; price: number | null }) {
  const [menus, facts] = await Promise.all([menuList().catch(() => []), placeFacts().catch(() => null)]);
  if (!area) return null;
  const about = (x: string) => {
    const p = facts?.prices[x];
    return p && "about" in p ? p.about : null;
  };
  const here = menus
    .filter((m) => m.area === area && m.id !== id && slugify(brandOf(m.name)) !== slugify(brandOf(name)))
    .map((m) => ({ m, cost: about(m.id) }))
    .filter((x) => x.cost != null)
    .sort((a, b) => Math.abs(a.cost! - (price ?? 200)) - Math.abs(b.cost! - (price ?? 200)));
  if (here.length < 2) return null;
  const all = menus.filter((m) => m.area === area).length;
  return (
    <section className="s-sec">
      <h2 className="s-h2">Also in {area}</h2>
      <p className="s-soft s-after-h">What each costs a head, about.</p>
      <ul className="s-cols">
        {here.slice(0, 8).map(({ m, cost }) => (
          <li key={m.id}>
            <Link href={menuPath(m.id, m.name, m.area)} prefetch={false} className="s-row s-place">
              <span className="s-list-name">
                {tidyName(m.name)}
                <span className="s-vh"> menu</span>
              </span>
              <span className="s-dots" aria-hidden />
              <Fig price={cost!} />
            </Link>
          </li>
        ))}
      </ul>
      <p className="s-after">
        <Link href={`/menus#${slugify(area)}`} prefetch={false} className="s-link">
          All {all} menus in {area}
        </Link>
      </p>
    </section>
  );
}
