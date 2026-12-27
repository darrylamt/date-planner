"use client";

import { DidNotLoad } from "@/components/admin/DidNotLoad";

/** A page whose reads failed. The menu and the tabs are outside it, so they stay. */
export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <DidNotLoad reset={reset} />;
}
