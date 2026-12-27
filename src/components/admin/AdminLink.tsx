"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, type ComponentProps } from "react";
import type { PrefetchKind } from "next/dist/client/components/router-reducer/router-reducer-types";

/** How long a pointer rests on a link before it is taken to mean it. */
const MEANT_IT_MS = 60;

/**
 * A link inside the admin that has usually loaded by the time it is clicked.
 *
 * The page is fetched while the pointer rests on the link, or as a finger
 * comes down on it. Next's own way, fetching a piece of every link on the
 * screen, asked the server for all 43 pages of the old menu on every load.
 *
 * "temporary" is the router's name for a page kept for thirty seconds: long
 * enough to be there for the click, short enough never to show old numbers.
 */
export function AdminLink({ href, onPointerEnter, onPointerLeave, onTouchStart, ...rest }: Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const load = () => router.prefetch(href, { kind: "temporary" as PrefetchKind });
  return (
    <Link
      {...rest}
      href={href}
      prefetch={false}
      onPointerEnter={(e) => {
        onPointerEnter?.(e);
        if (e.pointerType === "mouse") timer.current = setTimeout(load, MEANT_IT_MS);
      }}
      onPointerLeave={(e) => {
        onPointerLeave?.(e);
        if (timer.current) clearTimeout(timer.current);
      }}
      onTouchStart={(e) => {
        onTouchStart?.(e);
        load();
      }}
    />
  );
}
