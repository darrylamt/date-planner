"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/** Works out who moves now, instead of waiting for the night. */
export function RecomputePull() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const res = await fetch("/api/admin/pull", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (res?.ok) router.refresh();
  }

  return (
    <button type="button" className="btn2 btnsm" onClick={() => void run()} disabled={busy}>
      Work it out now
    </button>
  );
}
