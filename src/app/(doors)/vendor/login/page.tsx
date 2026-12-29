import type { Metadata } from "next";
import Link from "next/link";
import { PartnerDoor } from "@/components/site/PartnerDoor";

/* Outside app/vendor for the reason given at the venues' door. */
export const metadata: Metadata = {
  title: "Duro! for cake and flower shops",
  description: "Put your cakes and flowers into the plans people make on Duro!",
};

export default function VendorLoginPage({ searchParams }: { searchParams: { as?: string } }) {
  return (
    <PartnerDoor
      door="vendor"
      title="Be the cake at the birthday. The flowers on the date."
      say="People planning one on Duro! can add yours, with the pickup worked into the route."
      wrong={searchParams.as === "not-a-vendor" ? "You’re signed in, but not as a cake or flower shop. Sign in with your shop’s username instead." : null}
    >
      <Link href="/vendor/apply" prefetch={false} className="s-btn s-btn-line s-btn-wide">
        Not listed yet? Apply, it’s free
      </Link>
      <p className="s-note">
        Lost your password? <a href="mailto:partners@duroplans.com?subject=A%20new%20password%20for%20our%20shop" className="s-link">Write to us</a> and we’ll give you a new one.
      </p>
    </PartnerDoor>
  );
}
