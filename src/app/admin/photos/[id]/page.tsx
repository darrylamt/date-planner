import { notFound } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { VenueHead } from "@/components/admin/VenueHead";
import { VenuePhotos } from "@/components/admin/VenuePhotos";

export const dynamic = "force-dynamic";

/** One venue's pictures: the cover, the gallery and how the place looks. Nothing else. */
export default async function VenuePhotosPage({ params }: { params: { id: string } }) {
  const supabase = await adminDataClient(["photos"]);
  const { data } = await supabase
    .from("venues")
    .select("id, name, is_active, image_url, gallery_urls, aesthetics, instagram_handle, google_maps_url, areas(name)")
    .eq("id", params.id)
    .maybeSingle();
  if (!data) notFound();
  const v = data as unknown as {
    id: string;
    name: string;
    is_active: boolean;
    image_url: string | null;
    gallery_urls: string[] | null;
    aesthetics: number | null;
    instagram_handle: string | null;
    google_maps_url: string | null;
    areas: { name: string } | null;
  };

  return (
    <div className="max-w-[860px]">
      <VenueHead
        at="photos"
        venue={{ id: v.id, name: v.name, area: v.areas?.name ?? null, active: v.is_active }}
        end={
          <>
            {v.instagram_handle ? (
              <a href={`https://instagram.com/${v.instagram_handle.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="btn2 btnsm">
                <AdminIcon name="external" size={15} /> Instagram
              </a>
            ) : null}
            {v.google_maps_url ? (
              <a href={v.google_maps_url} target="_blank" rel="noreferrer" className="btn2 btnsm">
                <AdminIcon name="external" size={15} /> Google Maps
              </a>
            ) : null}
          </>
        }
      />
      <VenuePhotos venueId={v.id} initial={{ image_url: v.image_url ?? "", gallery_urls: v.gallery_urls ?? [], aesthetics: v.aesthetics }} />
    </div>
  );
}
