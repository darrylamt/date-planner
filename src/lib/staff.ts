import { cache } from "react";
import { createClient, createFreshServiceClient } from "./supabase/server";

/**
 * Staff logins with one job each (staff_roles, 0095).
 *
 * The admin was all or nothing (profiles.is_admin). Now a login can be given
 * one or more of these and nothing else; the database holds the line on every
 * write (0095's policies and triggers), and this decides which admin pages
 * and API routes a login may open at all.
 */
export { STAFF_ROLES, ROLE_LABEL, ROLE_BLURB, ROLE_HOME, STAFF_EMAIL_DOMAIN, staffEmail } from "./staffRoles";
export type { StaffRole } from "./staffRoles";
import { ROLE_HOME, STAFF_ROLES, type StaffRole } from "./staffRoles";

export interface AdminAccess {
  userId: string;
  email: string;
  isAdmin: boolean;
  roles: StaffRole[];
}

/**
 * Whose session this is, once per request. Null when signed out.
 *
 * getClaims rather than getUser (27 Dec 2026): the session is a token signed
 * by Supabase, and its signature is checked here with Supabase's public key
 * instead of by asking Supabase, which every admin page did three times over,
 * one after another, before it could read anything. An old token is still
 * renewed on the way, and one signed the older way is still asked about.
 *
 * It says who, never what they may do: that is read from the database on
 * every request (adminAccess), so removing a login still shuts it out at once.
 */
export const signedIn = cache(async (): Promise<{ id: string; email: string } | null> => {
  const { data, error } = await createClient().auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
});

/**
 * Who is asking and what they may do, once per request. Null when signed out
 * or neither. When the database can't say, this throws: nobody comes in
 * either way, but "no access" sent the owner to the sign-in page for a read
 * that had only failed.
 */
export const adminAccess = cache(async (): Promise<AdminAccess | null> => {
  const user = await signedIn();
  if (!user) return null;
  const db = createFreshServiceClient();
  const [{ data: profile, error: unread }, { data: roles, error: unlisted }] = await Promise.all([
    db.from("profiles").select("is_admin").eq("id", user.id).maybeSingle(),
    db.from("staff_roles").select("role").eq("user_id", user.id),
  ]);
  const isAdmin = Boolean((profile as { is_admin?: boolean } | null)?.is_admin);
  if (unread || (unlisted && !isAdmin)) throw new Error("Could not read who may come in.");
  const list = ((roles ?? []) as { role: string }[])
    .map((r) => r.role)
    .filter((r): r is StaffRole => (STAFF_ROLES as readonly string[]).includes(r));
  if (!isAdmin && !list.length) return null;
  return { userId: user.id, email: user.email, isAdmin, roles: list };
});

/** Whether this access may use something open to `roles` (admins may use everything). */
export function allows(access: AdminAccess | null, roles: readonly StaffRole[] = []): boolean {
  if (!access) return false;
  return access.isAdmin || roles.some((r) => access.roles.includes(r));
}

/** Where somebody who may not come in goes: the sign-in page, which says why to somebody signed in already. */
export async function wayIn(): Promise<string> {
  return (await signedIn()) ? "/staff/login?why=access" : "/staff/login";
}

/** Where a staff login lands: their first role's page. Admins land on Today. */
export function homeFor(access: AdminAccess): string {
  return access.isAdmin ? "/admin" : ROLE_HOME[access.roles[0]];
}
