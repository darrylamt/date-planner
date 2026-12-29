import { createClient as createBareClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { catalogueFetch } from "../catalogCache";

/** Standard server client bound to the request's auth cookies. */
export function createClient() {
  const cookieStore = cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component, middleware refreshes sessions.
          }
        },
      },
    }
  );
}

/**
 * Service-role client. Server-only; used for reading shared plans by slug
 * without exposing a public SELECT policy on the plans table.
 */
export function createServiceClient(): SupabaseClient {
  /*
   * Typed rather than left as the `any` a bare require returns. Admin pages
   * read through this now, and an untyped client silently turns every row it
   * hands back into `any`, which removes exactly the checking those pages
   * relied on before they were switched over.
   */
  return createBareClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}

/**
 * The service client, but every read fetched fresh, never from Next's data
 * cache. For pages whose rows change under them and must show it at once:
 * a shared plan switched to Surprise mode kept showing every stop in
 * production while the same code locally hid them (16 Nov 2026). Not the
 * default: pages built ahead of time (areas, menus, the sitemap) rely on it.
 *
 * The trap: a route with only a GET and `dynamic = "force-dynamic"` that never
 * reads a cookie keeps every read for good, signed or not. Such a route wants
 * this client, or `fetchCache = "force-no-store"` (the daily jobs, 27 Dec 2026).
 */
export function createFreshServiceClient(): SupabaseClient {
  return createBareClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

/**
 * For reading the catalogue to make a plan: no session, so every caller reads
 * the same rows, and repeated reads within a few minutes come from memory
 * (catalogCache.ts). The app's plans were already read this way, with no
 * cookie; the website's now are too. `service` for the trip engine, which
 * reads stay rooms the public key cannot. `tag` for a page that is kept: it
 * marks the page and what it read, so that both can be renewed before their
 * day is up (revalidateTag).
 */
export function createCatalogClient(service = false, tag?: string): SupabaseClient {
  return createBareClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    service ? process.env.SUPABASE_SERVICE_ROLE_KEY! : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: tag ? (input, init) => catalogueFetch(input, { ...init, next: { tags: [tag] } }) : catalogueFetch },
    }
  );
}

/**
 * Whoever is calling, however they authenticated.
 *
 * The website sends a cookie; the native app has no cookie jar and sends a
 * bearer token instead. Lifted from account deletion, which found that out the
 * hard way: reading only cookies meant the app could never be recognised.
 *
 * `anonymous` is Supabase's own flag, for routes that must not let a minted
 * anonymous session stand in for an account (0057, group outings).
 */
export async function getCaller(req: Request): Promise<{ id: string; anonymous: boolean } | null> {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const { data, error } = token
    ? await createFreshServiceClient().auth.getUser(token)
    : await createClient().auth.getUser();
  const user = error ? null : data.user;
  return user ? { id: user.id, anonymous: Boolean(user.is_anonymous) } : null;
}
