import { NextResponse } from "next/server";
import { appHome } from "@/lib/appHome";
import { createCatalogClient, createFreshServiceClient } from "@/lib/supabase/server";

/*
 * What the app's Home shows, in one answer (lib/appHome.ts,
 * 1 Jan 2027). The same for everybody, and nobody is named in asking, so the
 * edge keeps it: ten minutes, and the old one is handed out for an hour more
 * while a new one is worked out.
 */
export const dynamic = "force-dynamic";
// Without this a route with only a GET keeps its first read of the database for good (supabase/server.ts).
export const fetchCache = "force-no-store";
export const maxDuration = 30;

export async function GET() {
  try {
    return NextResponse.json(await appHome(createCatalogClient(), createFreshServiceClient()), {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
    });
  } catch (e) {
    console.error("the app's Home could not be put together", e);
    return NextResponse.json({ error: "Could not read what is on." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
