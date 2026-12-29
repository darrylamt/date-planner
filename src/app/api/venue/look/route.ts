import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { lookTag } from "@/lib/menuStyle";
import { createClient } from "@/lib/supabase/server";

/**
 * Save how a venue's menu page looks (0111), and renew the page.
 *
 * The editor wrote the row straight from the browser, and the page, which is
 * kept for a day, went on in its old colours until the day was up (put right
 * 29 Dec 2026). Written on the caller's own session, so who may change which
 * venue stays the database's rule: the venue's logins, and admins.
 */

const picture = z.string().trim().max(600).startsWith("https://").nullable();
const look = z.object({
  venue_id: z.string().uuid(),
  logo_url: picture,
  cover_url: picture,
  theme: z.enum(["light", "dark"]),
  accent: z.string().regex(/^#[0-9a-f]{6}$/i),
});

export async function POST(req: Request) {
  const db = createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again, then try once more." }, { status: 401 });

  const asked = look.safeParse(await req.json().catch(() => null));
  if (!asked.success) {
    const link = asked.error.issues.some((i) => /_url$/.test(String(i.path[0])));
    return NextResponse.json({ error: link ? "A picture’s link has to start with https://." : "Couldn’t read that. Refresh and try again." }, { status: 400 });
  }

  const { error } = await db
    .from("venue_menu_style")
    .upsert({ ...asked.data, accent: asked.data.accent.toUpperCase(), updated_at: new Date().toISOString(), updated_by: user.id }, { onConflict: "venue_id" });
  if (error) {
    // The database's own no: a login that doesn't run this venue.
    if (error.code === "42501") return NextResponse.json({ error: "This login can’t change that place." }, { status: 403 });
    console.error("a menu page's look could not be saved", asked.data.venue_id, error);
    return NextResponse.json({ error: "Couldn’t save. Try again in a minute." }, { status: 500 });
  }

  revalidateTag(lookTag(asked.data.venue_id));
  return NextResponse.json({ ok: true });
}
