import type { Metadata } from "next";
import { Site } from "@/components/site/Site";
import { safeNextPath } from "@/lib/safeHref";
import { skyAt } from "@/lib/sky";
import { SignIn } from "./SignIn";

export const metadata: Metadata = { title: "Sign in | Duro!" };

/** Made for each visit: it opens on the sky of the hour it is in Accra (UTC all year), and the form is there before any script has loaded. */
export default function LoginPage({ searchParams }: { searchParams: { next?: string | string[]; error?: string } }) {
  /*
   * The admin, unless something asked for them first (/pro). People plan in
   * the app, so the only other reason to sign in here is to run the catalogue.
   */
  const next = safeNextPath([searchParams.next].flat()[0], "/admin");
  return (
    <Site frame="quiet" action={null}>
      <SignIn next={next} sky={skyAt(new Date().toISOString().slice(11, 16))} linkError={searchParams.error === "link"} />
    </Site>
  );
}
