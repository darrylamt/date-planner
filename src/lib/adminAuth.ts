import { redirect } from "next/navigation";
import { adminAccess, allows, homeFor, signedIn, wayIn, type StaffRole } from "./staff";
import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * The admin gate, in one place.
 *
 * Every admin route repeated the same three steps, work out who is asking,
 * read profiles.is_admin, return 401 or 403, and a route that forgets one of them
 * is an endpoint that spends money for anyone who can guess its path. Having
 * one implementation means a new admin route cannot be quietly less protected
 * than the others.
 *
 * Returns a service-role client on success, or the response to send back.
 *
 * Service role, not the caller's own client, and that is the whole point. It
 * used to hand back the cookie client, which runs as `authenticated`, and
 * migration 0014 revoked SELECT on the venue columns from that role to stop
 * every signed-in account reading unapproved phone numbers. Admin is a flag on
 * a profile row rather than a database role, so an admin is `authenticated`
 * too, and the approve endpoint's first act is to read phone_pending. It has
 * been answering "Venue not found" for every approval ever since.
 *
 * Proved rather than reasoned about: a throwaway account with is_admin = true
 * running the approve route's exact select gets 42501 permission denied, while
 * the service role gets the row.
 *
 * The identity check above still runs on the caller's own cookies. Only the
 * reading and writing is elevated, and only after the caller has been shown to
 * be an admin, which is the same trade adminDataClient already makes for the
 * admin pages. Returning the elevated client from the gate itself means a new
 * admin route cannot forget to make it.
 */
export async function requireAdmin(): Promise<
  | { ok: true; supabase: ReturnType<typeof createServiceClient>; userId: string }
  | { ok: false; response: NextResponse }
> {
  // Read on every request, so an admin flag taken away is gone at once (staff.ts).
  const access = await adminAccess();
  if (!access) {
    const known = await signedIn();
    return {
      ok: false,
      response: known
        ? NextResponse.json({ error: "Admins only." }, { status: 403 })
        : NextResponse.json({ error: "Sign in required." }, { status: 401 }),
    };
  }
  if (!access.isAdmin) return { ok: false, response: NextResponse.json({ error: "Admins only." }, { status: 403 }) };
  return { ok: true, supabase: createServiceClient(), userId: access.userId };
}

/**
 * A client for admin pages to read with.
 *
 * Admin is a flag on a profile row rather than a database role, so every admin
 * is just `authenticated` as far as Postgres is concerned. That made column
 * privileges useless for protecting the phone and verification internals: any
 * grant wide enough for the admin screens was wide enough for every signed-in
 * account.
 *
 * Reading as the service role breaks that tie. Admin pages get everything,
 * `authenticated` can be narrowed to what an ordinary user needs, and the
 * check that decides which is which stays in code where it can be read.
 *
 * The identity check still runs against the caller's own cookies. Only the
 * reading is elevated, and only after the caller has been shown to be an
 * admin, so this is not a way around the gate.
 */
/**
 * The gate for an API route a staff role may use as well as an admin
 * (staff.ts, 0095): uploads for photos and events, Gaderin for events.
 * Everything else keeps requireAdmin.
 */
export async function requireStaff(roles: readonly StaffRole[]): Promise<
  | { ok: true; supabase: ReturnType<typeof createServiceClient>; userId: string; isAdmin: boolean }
  | { ok: false; response: NextResponse }
> {
  const access = await adminAccess();
  if (!access) return { ok: false, response: NextResponse.json({ error: "Sign in required." }, { status: 401 }) };
  if (!allows(access, roles)) return { ok: false, response: NextResponse.json({ error: "Not part of your role." }, { status: 403 }) };
  return { ok: true, supabase: createServiceClient(), userId: access.userId, isAdmin: access.isAdmin };
}

/**
 * The service client for an admin page, after checking who may see it.
 *
 * With no roles the page is for full admins; with roles, staff holding one of
 * them may see it too. Anybody else is sent to their own start page rather
 * than shown an error: a staff login that follows an old link lands somewhere
 * useful. (The layout has already turned away anybody with no access at all.)
 */
export async function adminDataClient(roles: readonly StaffRole[] = []) {
  const access = await adminAccess();
  // Nobody signed in, or somebody with no access. The layout sends them away too, but a page is drawn beside
  // its layout, not after it: this stops here, before there is a service-role client to hand back.
  if (!access) redirect(await wayIn());
  if (!allows(access, roles)) redirect(homeFor(access));
  return orThrow(createServiceClient());
}

type Answer = { error: { message: string } | null; status: number };
type Asked = { select: (...what: unknown[]) => PromiseLike<Answer> };

/**
 * A page's reads throw when the database couldn't answer (28 Dec 2026), and
 * the page says it didn't load (DidNotLoad.tsx). Pages take `data` and leave
 * the error, so out of reach used to draw an empty list, a venue's form
 * without its weekly nights, or advice to run a migration that ran long ago.
 *
 * 400, 404 and 406 are answers: no such table or column, an id that isn't
 * one, no such row. Those come back as they always did, for the page to word.
 */
function orThrow(db: SupabaseClient): SupabaseClient {
  const from = db.from.bind(db) as unknown as (table: string) => Asked;
  return Object.assign(db, {
    from: (table: string) => {
      const q = from(table);
      const select = q.select.bind(q);
      q.select = (...what) => {
        // The filters that follow hand back this same object, so this is what is waited for in the end.
        const read = select(...what);
        const then = read.then.bind(read) as Promise<Answer>["then"];
        const checked = (a: Answer) => {
          if (a.error && ![400, 404, 406].includes(a.status)) throw new Error(`${table} couldn't be read (${a.status}): ${a.error.message}`);
          return a;
        };
        read.then = ((ok, no) => then(checked).then(ok, no)) as typeof read.then;
        return read;
      };
      return q;
    },
  }) as SupabaseClient;
}
