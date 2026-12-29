import type { Metadata } from "next";
import { PartnerDoor } from "@/components/site/PartnerDoor";

/*
 * In a group of its own, not under app/venue: the portal's layout pins the
 * portal's colours, and this is a public page in the site's own.
 */
export const metadata: Metadata = {
  title: "Duro! for venues",
  description: "Keep your menu, hours and nights current, and see the bookings Duro! sends you.",
};

export default function VenueLoginPage({ searchParams }: { searchParams: { as?: string } }) {
  return (
    <PartnerDoor
      door="venue"
      title="Be the place in their plan"
      say="Keep your menu, hours and nights right, and see the bookings Duro! sends you."
      wrong={searchParams.as === "not-a-venue" ? "You’re signed in, but not with a venue’s login. Sign in with your venue’s username instead." : null}
    >
      {/* No reset link: the address behind a username takes no mail. */}
      <p className="s-note">
        Lost your password? <a href="mailto:partners@duroplans.com?subject=A%20new%20password%20for%20our%20venue" className="s-link">Write to us</a> and we’ll give you a new one. Not listed yet?{" "}
        <a href="mailto:partners@duroplans.com?subject=Listing%20on%20Duro!" className="s-link">
          Get in touch
        </a>
        .
      </p>
    </PartnerDoor>
  );
}
