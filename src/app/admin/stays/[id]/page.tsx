import { notFound } from "next/navigation";
import { StayForm, type StayDraft, type StayRoomDraft } from "@/components/admin/StayForm";
import { adminDataClient } from "@/lib/adminAuth";

export const dynamic = "force-dynamic";

const str = (x: unknown) => (x == null ? "" : String(x));

/** One stay, or "new" for a blank one (0099). */
export default async function AdminStayPage({ params }: { params: { id: string } }) {
  const db = await adminDataClient(["stays"]);
  const isNew = params.id === "new";
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const [areas, stay] = await Promise.all([
    db.from("areas").select("id, name").order("name"),
    isNew
      ? null
      : db
          .from("venues")
          .select("id, name, area_id, lat, lng, google_maps_url, google_place_id, phone, whatsapp_phone, booking_url, description, image_url, gallery_urls, is_active, stay_details(*), stay_rooms(*)")
          .eq("id", params.id)
          .eq("type", "stay")
          .maybeSingle(),
  ]);
  if (!isNew && !stay?.data) notFound();

  const v = (stay?.data ?? {}) as unknown as Record<string, unknown> & { stay_details?: Record<string, unknown> | null; stay_rooms?: Record<string, unknown>[] };
  const det = v.stay_details ?? {};
  const rooms = [...(v.stay_rooms ?? [])].sort((a, b) => Number(a.sort ?? 0) - Number(b.sort ?? 0));
  const initial: StayDraft = {
    id: isNew ? null : params.id,
    name: str(v.name),
    kind: str(det.kind) || "hotel",
    region: str(det.region),
    town: str(det.town),
    address: str(det.address),
    area_id: str(v.area_id),
    lat: str(v.lat),
    lng: str(v.lng),
    google_maps_url: str(v.google_maps_url),
    google_place_id: str(v.google_place_id),
    phone: str(v.phone),
    whatsapp_phone: str(v.whatsapp_phone),
    booking_url: str(v.booking_url),
    email: str(det.email),
    description: str(v.description),
    image_url: str(v.image_url),
    gallery_urls: (v.gallery_urls as string[] | null) ?? [],
    check_in: isNew ? "14:00" : str(det.check_in),
    check_out: isNew ? "11:00" : str(det.check_out),
    min_nights: str(det.min_nights),
    amenities: (det.amenities as string[] | undefined) ?? [],
    activities: ((det.activities as string[] | undefined) ?? []).join(", "),
    notes: str(det.notes),
    rates_checked_on: str(det.rates_checked_on),
    is_active: v.is_active !== false,
    rooms: rooms.map(
      (r): StayRoomDraft => ({
        id: r.id as string,
        name: str(r.name),
        room_type: str(r.room_type) || "double",
        sleeps: Number(r.sleeps) || 2,
        price_per_night_ghs: r.price_per_night_ghs == null ? null : Number(r.price_per_night_ghs),
        weekend_price_ghs: r.weekend_price_ghs == null ? null : Number(r.weekend_price_ghs),
        breakfast_included: r.breakfast_included === true,
        units: r.units == null ? null : Number(r.units),
        notes: (r.notes as string | null) ?? null,
        is_active: r.is_active !== false,
      })
    ),
  };

  return (
    <>
      <h1 className="mb-6">{isNew ? "Add a stay" : initial.name || "A stay"}</h1>
      <StayForm key={params.id} initial={initial} areas={(areas.data ?? []) as { id: string; name: string }[]} />
    </>
  );
}
