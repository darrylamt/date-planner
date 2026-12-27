import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/adminAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import type { PaletteVenue } from "@/components/admin/CommandPalette";

export const dynamic = "force-dynamic";

/** Every venue's name and area, for the admin's search: read once, when it is first opened. */
export async function GET() {
  // The roles with a page for one venue: the search opens that page.
  const gate = await requireStaff(["menus", "photos"]);
  if (!gate.ok) return gate.response;
  const rows = await fetchAllRows<{ id: string; name: string; is_active: boolean | null; areas: { name: string } | null }>(
    (a, b) => gate.supabase.from("venues").select("id, name, is_active, areas(name)").order("name").order("id").range(a, b) as never
  );
  const names: PaletteVenue[] = rows.map((v) => ({ id: v.id, name: v.name, area: v.areas?.name ?? null, active: v.is_active !== false }));
  return NextResponse.json(names, { headers: { "Cache-Control": "private, no-store" } });
}
