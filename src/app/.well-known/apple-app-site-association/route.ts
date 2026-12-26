import { NextResponse } from "next/server";

/**
 * Universal links (1.2.0; events added 6 Dec 2026, day-trip guides 10 Dec, group invitations 26 Dec): shared venue, event and Trips links open straight in the
 * app on an iPhone that has it; without it, the page shows (/v, /place, /guide, /g).
 */
export function GET() {
  return NextResponse.json(
    { applinks: { details: [{ appIDs: ["26H979HZC3.com.darrylamt.aduro"], components: [{ "/": "/v/*" }, { "/": "/e/*" }, { "/": "/place/*" }, { "/": "/guide/*" }, { "/": "/g/*" }] }] } },
    { headers: { "Cache-Control": "public, max-age=3600" } }
  );
}
