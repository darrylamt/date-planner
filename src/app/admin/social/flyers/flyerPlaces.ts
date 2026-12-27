import { fetchAllRows } from "@/lib/fetchAll";
import { createClient } from "@/lib/supabase/client";
import { PLACE_COLUMNS, placeChoice, type PlaceChoice, type PlaceRow } from "./flyerChoices";

let places: Promise<PlaceChoice[]> | null = null;
/** Every place, asked for when one is first looked for and kept for the visit. All seven hundred used to come with the page. */
export function allPlaces(): Promise<PlaceChoice[]> {
  places ??= fetchAllRows<PlaceRow>(
    (a, b) => createClient().from("venues").select(PLACE_COLUMNS).eq("is_active", true).order("name").order("id").range(a, b) as unknown as PromiseLike<{ data: PlaceRow[] | null; error: unknown }>
  ).then(
    (rows) => rows.map(placeChoice),
    (e) => {
      places = null;
      throw e;
    }
  );
  return places;
}
