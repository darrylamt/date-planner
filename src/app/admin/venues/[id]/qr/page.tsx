import { notFound } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { VenueHead } from "@/components/admin/VenueHead";
import { Bar, Switch } from "@/components/admin/ui";
import { QrSheet, stickerUrl } from "@/components/QrSheet";
import { PrintButton } from "./PrintButton";

export const dynamic = "force-dynamic";

/*
 * A venue's QR stickers on A4, to print or save as a PDF (owner, 13 Nov
 * 2026). The sheet itself is shared with the venue portal (QrSheet).
 */
export default async function VenueQrPage({ params, searchParams }: { params: { id: string }; searchParams: { size?: string } }) {
  const db = await adminDataClient();
  const { data } = await db.from("venues").select("id, name, is_active, areas(name)").eq("id", params.id).maybeSingle();
  const v = data as unknown as { id: string; name: string; is_active: boolean; areas: { name: string } | null } | null;
  if (!v) notFound();
  const large = searchParams.size === "large";
  const here = `/admin/venues/${v.id}/qr`;

  return (
    <div className="max-w-[900px]">
      <VenueHead at="qr" venue={{ id: v.id, name: v.name, area: v.areas?.name ?? null, active: v.is_active }} />
      <Bar end={<PrintButton />}>
        <Switch
          label="Size"
          current={large ? "large" : "small"}
          options={[
            { key: "small", label: "12 stickers", href: here },
            { key: "large", label: "4 table cards", href: `${here}?size=large` },
          ]}
        />
        <span className="text-[13px] text-mutedbrown">
          A4 sticker paper or card. Each code opens <a href={stickerUrl(v.id)} target="_blank" rel="noopener" className="font-semibold underline">its menu</a>, and scans are counted.
        </span>
      </Bar>
      <QrSheet venueId={v.id} venueName={v.name} large={large} />
    </div>
  );
}
