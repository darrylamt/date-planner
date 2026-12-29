import type { Metadata } from "next";
import { PartnerDoor } from "@/components/site/PartnerDoor";

/* Outside app/planner for the reason given at the venues' door. */
export const metadata: Metadata = {
  title: "Duro! for event planners",
  description: "Put your nights into the evenings people plan on Duro!",
};

export default function PlannerLoginPage({ searchParams }: { searchParams: { as?: string } }) {
  return (
    <PartnerDoor
      door="planner"
      title="Put your nights in people’s plans"
      say="When somebody plans an evening that fits your night, Duro! builds it around you: dinner before, the ride there, your night at the heart of it."
      wrong={searchParams.as === "not-a-planner" ? "You’re signed in, but not as an event planner. Sign in with your planner username instead." : null}
    >
      {/* No reset link: the address behind a username takes no mail. */}
      <p className="s-note">
        Lost your password? <a href="mailto:partners@duroplans.com?subject=A%20new%20planner%20password" className="s-link">Write to us</a> and we’ll give you a new one. Want a planner account?{" "}
        <a href="mailto:partners@duroplans.com?subject=Duro!%20planner%20account" className="s-link">
          Get in touch
        </a>
        .
      </p>
    </PartnerDoor>
  );
}
