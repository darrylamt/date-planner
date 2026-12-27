import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminChrome } from "@/components/admin/AdminChrome";
import { AdminActivity } from "@/components/admin/AdminActivity";
import { AdminBody, AdminHead } from "@/components/admin/AdminHead";
import { adminAccess, signedIn } from "@/lib/staff";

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
  // Staff sign in with a username (staff.ts); the page also offers the owner's own sign-in.
  const me = await signedIn();
  if (!me) redirect("/staff/login");

  // An admin, or a staff login with at least one role (0095).
  const access = await adminAccess();
  if (!access) {
    return (
      <main className="mx-auto flex min-h-screen w-full max-w-[560px] flex-col items-center justify-center px-9 text-center">
        <div className="vic h-14 w-14 rounded-bar text-[24px]">🔒</div>
        <h1 className="mt-6 font-display text-[28px] font-bold">Admins only</h1>
        <p className="mt-3 text-body text-mutedbrown">{me.email || "This account"} can&apos;t open the admin. Ask the owner for a login.</p>
        <Link href="/" className="btn2 btnsm mt-6 px-6">
          Back home
        </Link>
      </main>
    );
  }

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
