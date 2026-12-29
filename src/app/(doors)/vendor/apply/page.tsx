import type { Metadata } from "next";
import { Door } from "@/components/site/Door";
import { Site } from "@/components/site/Site";
import { clock, skyAt } from "@/lib/sky";
import { ApplyForm } from "./ApplyForm";

export const metadata: Metadata = {
  title: "Sell your cakes and flowers on Duro!",
  description: "People planning birthdays, dates and anniversaries add a cake or a bouquet to their plan. Free to be listed; they order and pay you directly.",
};

const PICKUP = "17:30";

/** A cake or flower shop asks to be listed. Nothing goes live from here (see ApplyForm). */
export default function VendorApplyPage() {
  const c = clock(PICKUP);
  return (
    <Site frame="quiet" action={null}>
      <Door
        sky={skyAt(PICKUP)}
        top={
          <p className="s-poster s-clock">
            {c.at}
            <small>{c.half}</small>
          </p>
        }
        title="Sell your cakes and flowers on Duro!"
        say="People planning birthdays, dates and anniversaries add a cake or a bouquet to their plan, and the pickup from you is worked into their route. It is free to be listed. They order and pay you directly."
      >
        <ApplyForm />
      </Door>
    </Site>
  );
}
