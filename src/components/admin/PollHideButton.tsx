"use client";

import { useRouter } from "next/navigation";
import { postTo } from "./Records";

/** Takes a suggested name out of the public poll, or puts it back. Its votes stay counted. */
export function PollHideButton({ name, hidden }: { name: string; hidden: boolean }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="adm-quiet"
      aria-label={`${hidden ? "Show" : "Hide"} ${name}`}
      onClick={async () => {
        if (!(await postTo("/api/admin/poll-hide", { name, hidden: !hidden }))) router.refresh();
      }}
    >
      {hidden ? "Show" : "Hide"}
    </button>
  );
}
