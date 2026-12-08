import Link from "next/link";
import { adminDataClient } from "@/lib/adminAuth";
import { areaCentroids } from "@/lib/areaCentroids";
import { fetchAllRows } from "@/lib/fetchAll";
import { AreaCheckRow } from "@/components/admin/AreaCheckRow";

export const dynamic = "force-dynamic";

const FAR_KM = 8;
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

/*
 * Venues whose map pin is far from their area (owner, 8 Dec 2026: Google's
 * address once filed an Accra place under Senchi). Each shows the areas its
 * pin is nearest, to move it in one click, or a link to fix a wrong pin.
 * Area centres are the median of their venues, so a few strays don't drag
 * them. Stays are included: Trips uses their area too.
 */
export default async function AreaCheckPage() {
  const db = await adminDataClient();
  const centres = (await areaCentroids(db)).filter((a): a is typeof a & { lat: number; lng: number } => a.lat != null && a.lng != null);
  const venues = await fetchAllRows<{ id: string; name: string; type: string; lat: number; lng: number; area_id: string; is_active: boolean; areas: { name: string; city: string | null } | null }>((a, b) =>
    db.from("venues").select("id, name, type, lat, lng, area_id, is_active, areas(name, city)").not("lat", "is", null).order("name").range(a, b) as never,
  );

  const rows = venues
    .map((v) => {
      const pin = { lat: Number(v.lat), lng: Number(v.lng) };
      const own = centres.find((c) => c.id === v.area_id);
      const off = own ? km(pin, own) : null;
      const nearest = centres
        .filter((c) => c.id !== v.area_id)
        .map((c) => ({ id: c.id, name: c.name, km: km(pin, c) }))
        .sort((a, b) => a.km - b.km)
        .slice(0, 3)
        .filter((c) => c.km < 5);
      return { v, off, nearest };
    })
    .filter((r) => r.off != null && r.off > FAR_KM)
    .sort((a, b) => b.off! - a.off!);

  return (
    <div className="max-w-[900px]">
      <Link href="/admin/areas" className="text-[13px] text-mutedbrown hover:underline">
        ← Areas
      </Link>
      <h1 className="mt-2 font-display text-[24px] font-bold">Check pins</h1>
      <p className="mt-1 text-[14px] text-mutedbrown">
        Venues whose map pin is more than {FAR_KM} km from the middle of their area: {rows.length} now. Either the area is wrong
        (move it to one its pin is near), or the pin is wrong (open the venue and fix it). Upcoming events move with the venue.
      </p>
      <ul className="mt-5 grid gap-3">
        {rows.map(({ v, off, nearest }) => (
          <li key={v.id} className="rounded-card border border-line p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Link href={`/admin/venues/${v.id}`} className="text-[16px] font-bold hover:underline">
                {v.name}
              </Link>
              <span className="text-[13px] text-mutedbrown">
                {v.type}
                {v.is_active ? "" : " · switched off"}
              </span>
            </div>
            <div className="mt-0.5 text-[14px] text-cocoa">
              Filed under <b>{v.areas?.name ?? "no area"}</b>
              {v.areas?.city ? ` (${v.areas.city})` : ""}, {off!.toFixed(0)} km from its pin ·{" "}
              <a href={`https://www.google.com/maps?q=${v.lat},${v.lng}`} target="_blank" rel="noreferrer" className="text-flame underline">
                see the pin
              </a>
            </div>
            <div className="mt-2">
              {nearest.length ? (
                <AreaCheckRow venueId={v.id} options={nearest} />
              ) : (
                <span className="text-[13px] text-mutedbrown">No area of ours is near its pin: check the pin, or add an area for it in Areas.</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
