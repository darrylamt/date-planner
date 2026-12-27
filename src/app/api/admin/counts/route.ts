import { NextResponse } from "next/server";
import { ADMIN_SECTIONS, mayOpen } from "@/components/admin/adminNavModel";
import { adminCounts, type AdminCounts } from "@/lib/adminCounts";
import { adminAccess } from "@/lib/staff";

export const dynamic = "force-dynamic";

/**
 * The admin menu's numbers, asked for by the browser behind the page
 * (components/admin/adminLive.ts). ?fresh=1 right after something was saved.
 *
 * Staff are sent only the numbers on their own pages: a tab they cannot open
 * is not theirs to know about.
 */
export async function GET(req: Request) {
  const access = await adminAccess();
  if (!access) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const counts = await adminCounts({ fresh: new URL(req.url).searchParams.has("fresh") });
  return NextResponse.json(access.isAdmin ? counts : theirs(counts, access), { headers: { "Cache-Control": "private, no-store" } });
}

/** The counts their pages' badges read, found by asking each badge what it looks at. */
function theirs(counts: AdminCounts, access: Parameters<typeof mayOpen>[1]): Partial<AdminCounts> {
  const out: Partial<AdminCounts> = {};
  const watched = new Proxy(counts, {
    get(all, key) {
      if (typeof key === "string" && key in all) out[key as keyof AdminCounts] = all[key as keyof AdminCounts];
      return all[key as keyof AdminCounts];
    },
  });
  for (const s of ADMIN_SECTIONS) for (const p of s.pages) if (mayOpen(p, access)) p.badge?.(watched);
  return out;
}
