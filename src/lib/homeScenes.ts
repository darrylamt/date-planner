import type { SupabaseClient } from "@supabase/supabase-js";
import type { PlanInputs } from "./types";

/*
 * The photo behind each occasion at the top of the app's Home (1 Jan 2027).
 *
 * Chosen by eye, one at a time, and each with the part of it to keep: the
 * occasion is written across its lower half, so a good photo of a place is not
 * always a good one here. All are the catalogue's own. Left out: children,
 * faces where the words go, Christmas decorations, pictures that need a credit
 * printed with them, and hotels.
 *
 * To add one: its place, its file name in the images bucket, and where to hold
 * the cut, across and down, from 0 to 100.
 */
type Occasion = PlanInputs["occasion"];
interface Scene {
  venue: string;
  /** What the tag on the photo says: the place, without "Restaurant and Bar". */
  name: string;
  file: string;
  x: number;
  y: number;
}

const s = (venue: string, name: string, file: string, x = 50, y = 50): Scene => ({ venue, name, file, x, y });

const BELLA = "9fd7b59f-d221-4a42-b215-20d79b0288e5";
const LUCA = "1ebaa9db-00dd-428b-9fc8-d30cf84d3ea5";
const PABLO = "1e2de549-5f90-4adc-815c-38d188557c42";
const ILONA = "5f8727c3-62d8-4141-b890-f136c982922e";
const MOOD = "fdd0b381-c632-479c-9e29-a62a0faaf246";
const COCO = "d8176c8d-972b-46ca-8413-7e8ef153fd59";

/** In the order Home shows them, which is also who is given a place first when two would show the same one. */
export const SCENES: Partial<Record<Occasion, Scene[]>> = {
  date_night: [
    s(BELLA, "Bella Dolce Vita", "56de0aac-5873-49f1-8647-e3f70414e681.jpg", 36, 50),
    s(LUCA, "Luca", "c509b8a3-b7ce-4ea8-80bd-fdb6cad6b497.jpg", 50, 40),
    s(ILONA, "Ilona", "877ae658-1522-49d0-b34c-1cc9d6943f28.jpg"),
    s(PABLO, "Saint Pablo", "e55349d8-9b80-4156-9d7c-89dc4f5785f2.jpg"),
  ],
  first_date: [
    s("28562391-12e4-45b1-ab41-b110f9bd74da", "De Keuken", "2c65f15d-937b-4d04-804f-69e130bdb3a3.webp", 50, 40),
    s("a3d45875-d2e1-4b97-8843-eab512e8e440", "Kaya", "98d1f9c7-a719-4642-a5dd-65bb0a3626d3.jpg"),
    s(MOOD, "Mood Bar", "0d2d85ab-343f-4117-b689-df1559483360.jpg"),
    s(COCO, "Coco Eats", "9732fd7b-6c4e-490d-9101-886fe550cb1c.jpg"),
  ],
  friend_outing: [
    s("bf07b1a5-dc98-492c-80de-96556c99e524", "Shuko", "d67e55e3-3409-4d95-b9e1-e3ce7313c859.jpg"),
    s("34eb299c-2249-42ec-b24e-3ff571439ad1", "Exhale", "e3496a2b-e505-43b8-9c54-ac733307239e.webp", 20, 30),
    s("109cb4c7-740a-41d7-88f7-3fd763766c49", "Cypher Zone", "168c73a3-f5ac-479d-b772-8694b0830797.jpg"),
    s("77f856a6-47cf-4ba7-ac94-f2d28136d92b", "+233 Jazz Bar", "366252da-9308-4d8f-8ecf-f649f5d00ec4.jpg"),
    s("e7d5be73-e4b5-4e80-a6da-f940823f91c9", "The Classroom", "aa3559b4-5ba9-4e0d-92b9-5983f32e05e5.jpg", 40, 50),
  ],
  birthday: [
    s("a146d367-5993-4b4c-b05e-59836988a388", "Bella Afrik", "6484d98e-0f47-44d0-b11f-8fcf6d12ee5f.jpg", 50, 30),
    s(MOOD, "Mood Bar", "0d2d85ab-343f-4117-b689-df1559483360.jpg"),
    s("dc0013a2-13b1-4f2b-af3d-6a60de7fedbf", "Azmera", "3103ddc9-249d-4ca2-991d-ac7015259aa3.jpg"),
    s("872ac410-af3a-44ee-9e57-3e67903799a3", "Beehive", "19a0a06b-12a1-489f-8387-5bbd2e1331bb.jpg"),
    s(ILONA, "Ilona", "bcd9b75c-9527-4d89-ae0b-30fa3d4099f0.jpg", 50, 20),
  ],
  solo_day: [
    s("d690739a-e516-4feb-b93e-800c700ccbb9", "Kwae Terrace", "41bdd7e9-d1b3-4cf6-a5b7-ba2fafe220e1.webp", 50, 40),
    s(COCO, "Coco Eats", "9732fd7b-6c4e-490d-9101-886fe550cb1c.jpg"),
    s("3eed39dc-6a47-433d-a0bc-865eec882325", "Villa Vista", "b1df8611-cc21-4d2a-a977-247d0dd4f234.jpg", 50, 60),
    s("f269f147-a12d-4bbd-8458-af847f6a4054", "e-Ananse Library", "5b173e55-8114-4d83-b0f4-717dc0b248a2.jpg"),
  ],
  family_day: [
    s("0775aa51-81bf-474f-9141-5641bdf4c2db", "Afrikana Beach House", "e552f30c-9c03-4260-86df-1caa222bc927.jpg", 50, 40),
    s("36c83fd5-0139-495c-b6d7-54035bc13262", "Game It Up", "901fca25-a2a6-44b7-ba08-8c50449e9005.jpg"),
    s("4e461999-c71d-4928-a2b4-29eb68122571", "Accra Zoo", "bd99fe71-6cf5-4ae3-b00e-20a7c319dd98.jpg", 50, 30),
    s("0ed6ba78-97aa-4775-ab9f-f46c8ff26fce", "Sandbox", "f3055e19-95f4-4ebf-88ae-3c67f046b93d.webp"),
  ],
  anniversary: [
    s("fafd8373-4ff6-4a7b-b5fd-bfcb966832a5", "Sky Bar 25", "0ab48642-ed35-4dea-ac57-ffe9f5b01a35.jpg"),
    s("7ed84373-1a28-4e98-ae87-0e4d10ffdcc7", "Asana", "96599227-0da1-4aa1-85b4-5a6b562ca207.webp"),
    s("c45fcfbe-5ec8-4287-bbc5-12d14f7d351e", "Antioch", "3cb6a3ca-38d8-4d82-8a98-c7415a902882.webp"),
  ],
  celebration: [
    s(PABLO, "Saint Pablo", "f35b1eef-bc14-4c52-b73d-12f68ee4785a.jpg"),
    s("c1f74d9b-adf9-49ff-8805-e89a31a7bfe5", "Laboma Beach", "fcc8950a-c547-44e2-92d7-1b2809669802.webp", 50, 40),
    s("b5dfecb9-4315-426a-b287-51888d442204", "Pit Stop", "704023d6-881f-4e1e-8326-2c4c44ee36ad.webp", 40, 50),
    s(LUCA, "Luca", "6d5e18e7-9ade-4186-8afa-39fb6509fc4a.jpg"),
  ],
};

/** How the cut is made (api/home/scene). Change it and every address below changes too, so no phone keeps an old cut. */
export const CUT = { version: 1, shape: 0.72, width: 900, quality: 74 } as const;

const keyOf = (p: Scene) => `${p.file.slice(0, 36)}-${p.x}-${p.y}-${CUT.version}`;

/** The photo an address is for. Only these: the address says which one, never where to read it from. */
export function sceneAt(key: string): (Scene & { url: string }) | null {
  for (const list of Object.values(SCENES)) {
    const p = list?.find((x) => keyOf(x) === key);
    if (p) return { ...p, url: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/images/venues/${p.file}` };
  }
  return null;
}

export interface HomeScene {
  for: Occasion;
  /** Where on this site the cut is. */
  image: string;
  venue: string;
  name: string;
}

type Place = { id: string; image_url: string | null; gallery_urls: string[] | null; is_active: boolean | null };

/**
 * One photo for each occasion, the next in its list each day. A place that has
 * been switched off, or no longer has that picture, is passed over, and no
 * place is shown twice on one day.
 */
export function scenesOn(today: string, places: Place[]): HomeScene[] {
  // Counted from the day it began, when each list showed its first.
  const day = Math.max(0, Math.round((Date.parse(today) - Date.parse("2027-01-01")) / 864e5));
  const byId = new Map(places.map((p) => [p.id, p]));
  const there = (x: Scene) => {
    const p = byId.get(x.venue);
    return Boolean(p && p.is_active !== false && [p.image_url, ...(p.gallery_urls ?? [])].some((u) => u?.endsWith(`/${x.file}`)));
  };
  const shown = new Set<string>();
  return (Object.entries(SCENES) as [Occasion, Scene[]][]).flatMap(([occasion, list]) => {
    const turn = list.map((_, i) => list[(day + i) % list.length]).filter(there);
    const p = turn.find((x) => !shown.has(x.venue)) ?? turn[0];
    if (!p) return [];
    shown.add(p.venue);
    return [{ for: occasion, image: `/api/home/scene/${keyOf(p)}`, venue: p.venue, name: p.name }];
  });
}

export async function homeScenes(db: SupabaseClient, today: string): Promise<HomeScene[]> {
  const ids = [...new Set(Object.values(SCENES).flatMap((list) => (list ?? []).map((p) => p.venue)))];
  const { data, error } = await db.from("venues").select("id, image_url, gallery_urls, is_active").in("id", ids);
  if (error) throw error;
  return scenesOn(today, (data ?? []) as Place[]);
}
