import { notFound } from "next/navigation";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { AdminLink } from "@/components/admin/AdminLink";
import { DestinationForm, type DestinationDraft } from "@/components/admin/DestinationForm";
import { NeedsMigration } from "@/components/admin/ui";
import { adminDataClient } from "@/lib/adminAuth";
import { CITY_CENTRES } from "@/lib/neighbourhoods";
import { TRAVEL_MODES, routesTo, tripFareText, type Destination, type IntercityRoute } from "@/lib/trips";

export const dynamic = "force-dynamic";

const str = (x: unknown) => (x == null ? "" : String(x));

const BLANK: DestinationDraft = {
  existing: false, slug: "", name: "", region: "", town: "", gateway_town: "", last_leg: "", lat: "", lng: "",
  radius_km: "10", road_km_from_accra: "", blurb: "", highlights: "", best_time: "", hero_image: "", image_credit: "",
  image_license: "", image_source: "", wiki_url: "", notes: "", is_active: true, sort: "500",
};

/** One destination, or "new" for a blank one (0101), with the ways there in the middle of it. */
export default async function AdminDestinationPage({ params }: { params: { slug: string } }) {
  const db = await adminDataClient(["stays"]);
  const isNew = params.slug === "new";
  const [dest, routes] = await Promise.all([
    isNew ? null : db.from("destinations").select("*").eq("slug", params.slug).maybeSingle(),
    db.from("intercity_routes").select("*").order("from_town").order("operator"),
  ]);
  if (dest?.error || routes.error) return <NeedsMigration file="0101_trips.sql" />;
  if (!isNew && !dest?.data) notFound();

  const d = (dest?.data ?? null) as Destination | null;
  const all = (routes.data ?? []) as IntercityRoute[];
  const ways = d ? routesTo(d, all) : [];
  const towns = [...new Set([...Object.keys(CITY_CENTRES), ...all.flatMap((r) => [r.from_town, r.to_town])])].sort();
  const initial: DestinationDraft = !d
    ? BLANK
    : {
        existing: true,
        slug: d.slug,
        name: d.name,
        region: d.region,
        town: str(d.town),
        gateway_town: d.gateway_town,
        last_leg: str(d.last_leg),
        lat: str(d.lat),
        lng: str(d.lng),
        radius_km: str(d.radius_km),
        road_km_from_accra: str(d.road_km_from_accra),
        blurb: str(d.blurb),
        highlights: (d.highlights ?? []).join("\n"),
        best_time: str(d.best_time),
        hero_image: str(d.hero_image),
        image_credit: str(d.image_credit),
        image_license: str(d.image_license),
        image_source: str(d.image_source),
        wiki_url: str(d.wiki_url),
        notes: str(d.notes),
        is_active: d.is_active,
        sort: str(d.sort),
      };

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1>{d ? d.name : "Add a destination"}</h1>
        {d ? (
          <AdminLink href={`/admin/stays/find?d=${d.slug}`} className="btn2 btnsm">
            <AdminIcon name="search" size={15} /> Find stays here
          </AdminLink>
        ) : null}
      </div>
      <DestinationForm key={params.slug} initial={initial} towns={towns}>
        {d ? <Ways town={d.gateway_town} ways={ways} /> : null}
      </DestinationForm>
    </>
  );
}

/** How people get to its town. Changed under Getting there, where one bus serves every destination it reaches. */
function Ways({ town, ways }: { town: string; ways: IntercityRoute[] }) {
  return (
    <div>
      <div className="mb-[5px] flex flex-wrap items-center justify-between gap-2">
        <span className="flbl !mb-0">Ways to {town}</span>
        <AdminLink href={`/admin/trips/routes?town=${encodeURIComponent(town)}`} className="text-[13px] font-semibold text-flame">
          {ways.length ? "Change them" : "Add one"}
        </AdminLink>
      </div>
      <div className="adm-list">
        {ways.map((r) => (
          <div key={r.id} className={`adm-line flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3.5 py-2.5 text-[14px] ${r.is_active ? "" : "text-mutedbrown"}`}>
            <span>
              <span className="font-semibold">{r.operator}</span>
              {r.service ? ` ${r.service}` : ""}
              <span className="text-mutedbrown">
                {" "}
                · {TRAVEL_MODES.find((m) => m.id === r.mode)?.label} from {r.to_town === town ? r.from_town : r.to_town}
                {r.is_active ? "" : " · hidden"}
              </span>
            </span>
            <span className="tabular-nums">{tripFareText(r.fare_min_ghs, r.fare_max_ghs) ?? <span className="text-staletext">No fare yet</span>}</span>
          </div>
        ))}
        {ways.length ? null : <div className="px-3.5 py-2.5 text-[14px] text-mutedbrown">None yet, so no trip can go there.</div>}
      </div>
    </div>
  );
}
