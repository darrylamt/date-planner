import type { Metadata } from "next";
import { Site } from "@/components/site/Site";
import { skyAt } from "@/lib/sky";
import { NewPassword } from "./NewPassword";

export const metadata: Metadata = { title: "Set a new password | Duro!" };

// Opens on the sky of the hour it is, as /login does.
export const dynamic = "force-dynamic";

export default function ResetPasswordPage() {
  return (
    <Site frame="quiet" action={null}>
      <NewPassword sky={skyAt(new Date().toISOString().slice(11, 16))} />
    </Site>
  );
}
