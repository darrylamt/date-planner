import { NextResponse } from "next/server";
import { createServiceClient, getCaller } from "@/lib/supabase/server";
import { grantProWeek, trialAvailable } from "@/lib/proWeek";

/*
 * The free week of Pro offered after a first plan (0119; src/lib/proWeek.ts).
 *   GET   whether this account can still start it
 *   POST  start it
 * Signed-in accounts only: an anonymous session has nowhere to keep it.
 */
export const dynamic = "force-dynamic";

async function who(req: Request) {
  const caller = await getCaller(req).catch(() => null);
  return caller && !caller.anonymous ? caller.id : null;
}

export async function GET(req: Request) {
  const id = await who(req);
  if (!id) return NextResponse.json({ available: false });
  return NextResponse.json({ available: await trialAvailable(createServiceClient(), id).catch(() => false) });
}

export async function POST(req: Request) {
  const id = await who(req);
  if (!id) return NextResponse.json({ ok: false, message: "Sign in to start your free week." }, { status: 401 });
  const r = await grantProWeek(createServiceClient(), id, "trial");
  if (r.granted) return NextResponse.json({ ok: true, until: r.until });
  return NextResponse.json(
    {
      ok: false,
      message:
        r.reason === "already-had" ? "You've had your free week already." : r.reason === "already-pro" ? "You already have Pro." : "That didn't work. Try again in a moment.",
    },
    { status: r.reason === "error" ? 500 : 409 },
  );
}
