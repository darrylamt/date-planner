import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/adminAuth";
import { isNeighbourhood } from "@/lib/areas";
import { fetchAllRows } from "@/lib/fetchAll";
import { fold } from "@/lib/fold";

export const dynamic = "force-dynamic";

/** Admin -> Areas: add one, change its name or its town, or take an empty one away. */
const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), id: z.string().uuid().optional(), name: z.string().trim().min(2).max(60), town: z.string().trim().min(2).max(60) }),
  z.object({ action: z.literal("delete"), id: z.string().uuid() }),
]);

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const gate = await requireAdmin();
  if (!gate.ok) return gate.response;
  const db = gate.supabase;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("It needs a name and a town.");
  const b = parsed.data;

  if (b.action === "delete") {
    const { data, error } = await db.from("areas").delete().eq("id", b.id).select("id");
    // Whatever is filed under it holds it: a place, or an event long over.
    if (error?.code === "23503") return bad("Places or events are still filed under it, so it has to stay.", 409);
    if (error) return bad("That didn't work. Try again.", 500);
    return data?.length ? NextResponse.json({ ok: true }) : bad("It has gone already. Reload the page.", 404);
  }

  const areas = await fetchAllRows<{ id: string; name: string; city: string | null }>((from, to) => db.from("areas").select("id, name, city").order("id").range(from, to)).catch(() => null);
  if (!areas) return bad("That didn't save. Try again.", 500);
  const was = areas.find((a) => a.id === b.id);
  if (b.id && !was) return bad("It has gone. Reload the page.", 404);
  // "cape coast" is the Cape Coast there is, not a second town in the app.
  const town = areas.find((a) => fold(a.city || "Accra") === fold(b.town))?.city || b.town;
  if (areas.some((a) => a.id !== b.id && fold(a.name) === fold(b.name) && fold(a.city || "Accra") === fold(town))) return bad(`${town} already has an area called ${b.name}.`, 409);
  if (was?.name !== b.name && !isNeighbourhood(b.name)) return bad(`${b.name} is a district. Use the name people there would give.`);

  const row = { name: b.name, city: town };
  const { data, error } = was ? await db.from("areas").update(row).eq("id", was.id).select("id") : await db.from("areas").insert(row).select("id");
  if (error || !data?.length) return bad("That didn't save. Try again.", 500);
  return NextResponse.json({ ok: true });
}
