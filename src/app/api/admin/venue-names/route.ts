import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import type { PaletteVenue } from "@/components/admin/CommandPalette";

export const dynamic = "force-dynamic";

/** Every venue's name and area, for the search and for choosing one in a form: read once, when it is first wanted. */
export async function GET() {
  // The roles with a page for one venue, which the search opens, and the one that says where an event is.
  const gate = await requireStaff(["menus", "photos", "events"]);
  if (!gate.ok) return gate.response;
  const rows = await fetchAllRows<{ id: string; name: string; type: string; area_id: string; is_active: boolean | null; areas: { name: string } | null }>(
    (a, b) => gate.supabase.from("venues").select("id, name, type, area_id, is_active, areas(name)").order("name").order("id").range(a, b) as never
  );
  const names: PaletteVenue[] = rows.map((v) => ({
    id: v.id,
    name: v.name,
    area: v.areas?.name ?? null,
    area_id: v.area_id,
    active: v.is_active !== false,
    ...(v.type === "stay" ? { stay: true as const } : {}),
  }));
  return NextResponse.json(names, { headers: { "Cache-Control": "private, no-store" } });
}
