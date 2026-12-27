import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminChrome } from "@/components/admin/AdminChrome";
import { AdminActivity } from "@/components/admin/AdminActivity";
import { AdminBody, AdminHead } from "@/components/admin/AdminHead";
import { DidNotLoad } from "@/components/admin/DidNotLoad";
import { adminAccess, wayIn } from "@/lib/staff";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Duro! admin", robots: { index: false, follow: false } };

/**
 * /admin, for admins (profiles.is_admin) and staff logins (staff_roles, 0095),
 * who see only their own pages.
 *
 * All the frame needs from the server is who is asking. The menu's numbers
 * and the search's venue names are asked for by the browser once it is drawn
 * (adminLive.ts): read here, they held every page open while 1.9 MB of venues
 * came over for a dozen badges.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // An admin, or a staff login with at least one role (0095). Everybody else goes to the sign-in page, signed in or not:
  // a note saying "Admins only" left a staff member who was signed in as themselves with nowhere to put their login.
  const access = await adminAccess().catch(() => undefined);
  // Not told who this is, so nothing is shown; but that isn't the same as being told they may not come in.
  if (access === undefined)
    return (
      <div className="admin grid min-h-dvh content-center p-6">
        <div className="mx-auto w-full max-w-md">
          <DidNotLoad />
        </div>
      </div>
    );
  if (!access) redirect(await wayIn());

  const who = { isAdmin: access.isAdmin, roles: access.roles };
  return (
    <div className="admin adm-root">
      <AdminChrome email={access.email} access={who} />
      <main className="adm-main">
        <div className="adm-content">
          <AdminHead access={who} />
          <AdminBody>{children}</AdminBody>
        </div>
      </main>
      <Suspense fallback={null}>
        <AdminActivity />
      </Suspense>
    </div>
  );
}
