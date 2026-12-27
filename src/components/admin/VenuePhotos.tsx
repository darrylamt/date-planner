"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Field, FieldGroup } from "./Field";
import { ImageField, ImageListField } from "./ImageField";
import { SaveBar } from "./SaveBar";
import { useUnsaved } from "./adminLive";

type Photos = { image_url: string; gallery_urls: string[]; aesthetics: number | null };

const LOOKS = [
  [1, "Plain"],
  [2, "Ordinary"],
  [3, "Nice"],
  [4, "Beautiful"],
  [5, "Stunning"],
] as const;

/**
 * A venue's pictures, and only those. Saves image_url, gallery_urls and
 * aesthetics; the database keeps every other column as it was for a photos
 * login (0095), so this form sends nothing else.
 */
export function VenuePhotos({ venueId, initial }: { venueId: string; initial: Photos }) {
  const router = useRouter();
  const [p, setP] = useState<Photos>(initial);
  const [saved, setSaved] = useState<Photos>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = JSON.stringify(p) !== JSON.stringify(saved);
  useUnsaved(changed);

  async function save() {
    setBusy(true);
    setError(null);
    const { error } = await createClient()
      .from("venues")
      .update({
        image_url: p.image_url.trim() || null,
        gallery_urls: p.gallery_urls.map((u) => u.trim()).filter(Boolean),
        aesthetics: p.aesthetics,
      })
      .eq("id", venueId);
    setBusy(false);
    if (error) return setError(`That didn't save: ${error.message}`);
    setSaved(p);
    router.refresh();
  }

  return (
    <>
      <FieldGroup title="Cover" help="The one that leads the card: the place itself, in daylight if you can.">
        <div className="md:col-span-2">
          <ImageField label="" value={p.image_url} onChange={(image_url) => setP({ ...p, image_url })} folder="venues" />
        </div>
      </FieldGroup>
      <FieldGroup title="More pictures" help="Three or more, in the order they are swiped through: inside, the food, the view.">
        <div className="md:col-span-2">
          <ImageListField label="" values={p.gallery_urls} onChange={(gallery_urls) => setP({ ...p, gallery_urls })} folder="venues" />
        </div>
      </FieldGroup>
      <FieldGroup title="How the place looks" help="Going by its pictures. Plans for special nights lean towards the beautiful ones. Leave it empty if you can't tell.">
        <Field label="" wide>
          <div className="adm-pills">
            {LOOKS.map(([n, label]) => (
              <button key={n} type="button" className="adm-pill" aria-pressed={p.aesthetics === n} onClick={() => setP({ ...p, aesthetics: p.aesthetics === n ? null : n })}>
                {label}
              </button>
            ))}
          </div>
        </Field>
      </FieldGroup>
      <SaveBar error={error}>
        <button type="button" className="btn btnsm px-7" onClick={save} disabled={busy || !changed}>
          {busy ? "Saving…" : "Save"}
        </button>
      </SaveBar>
    </>
  );
}
