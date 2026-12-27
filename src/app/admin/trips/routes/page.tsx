import { IntercityRoutes } from "@/components/admin/IntercityRoutes";
import { WhereToLook } from "@/components/admin/WhereToLook";
import { NeedsMigration } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { CITY_CENTRES } from "@/lib/neighbourhoods";
import type { IntercityRoute } from "@/lib/trips";

export const dynamic = "force-dynamic";

/** Every way between towns (0101). ?town= opens it on one, from a destination's page. */
export default async function AdminTripRoutesPage({ searchParams }: { searchParams: { town?: string } }) {
  const db = await adminDataClient(["stays"]);
  const [routes, dest] = await Promise.all([
    db.from("intercity_routes").select("*").order("to_town").order("operator").order("service"),
    db.from("destinations").select("gateway_town, town"),
  ]);
  if (routes.error) return <NeedsMigration file="0101_trips.sql" />;

  const rows = (routes.data ?? []) as IntercityRoute[];
  // Towns to offer: ours, every destination's, and every one already on a line.
  const towns = new Set<string>(Object.keys(CITY_CENTRES));
  for (const d of (dest.data ?? []) as { gateway_town: string; town: string | null }[]) {
    towns.add(d.gateway_town);
    if (d.town) towns.add(d.town);
  }
  for (const r of rows) towns.add(r.from_town).add(r.to_town);

  return (
    <>
      <IntercityRoutes routes={rows} towns={[...towns].sort()} town={searchParams.town ?? ""} />
      <WhereToLook
        sources={[
          { name: "VIP Jeoun's fares, 8 April 2026", href: "https://www.graphic.com.gh/news/general-news/vip-jeoun-transport-hikes-fares-effective-wednesday-cites-first-review-in-two-years.html", note: "24 of its 42 executive routes and 18 of its 33 standard ones. The rest are on the notice at its stations." },
          { name: "Intercity STC", note: "No list online. Call a terminal or ask at the counter." },
          { name: "Africa World Airlines", href: "https://www.flyafricaworld.com/", note: "Its first page has the lowest fare to Kumasi, Takoradi and Tamale. It changes by date." },
          { name: "PassionAir", href: "https://flypassionair.com/", note: "Kumasi, Tamale, Takoradi, Wa and Sunyani. Look its fares up by hand." },
        ]}
      />
    </>
  );
}
