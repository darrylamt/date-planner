import { adminDataClient } from "@/lib/adminAuth";
import { KitchenEditor } from "@/components/admin/KitchenEditor";

export const dynamic = "force-dynamic";

/** Only the places somebody eats or drinks at: an arcade has no kitchen. */
export default async function KitchensPage() {
  const supabase = await adminDataClient(["menus"]);
  const { data } = await supabase
    .from("venues")
    .select("id, name, type, cuisines, areas(name)")
    .eq("is_active", true)
    .in("type", ["restaurant", "cafe", "lounge", "dessert"])
    .order("name");
  const rows = (data ?? []) as unknown as { id: string; name: string; type: string; cuisines: string[] | null; areas: { name: string } | null }[];
  return <KitchenEditor rows={rows.map((v) => ({ id: v.id, name: v.name, type: v.type, cuisines: v.cuisines ?? [], area: v.areas?.name ?? "" }))} />;
}
