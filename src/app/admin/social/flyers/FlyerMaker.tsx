"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { FilmChoice } from "@/lib/filmFlyers";
import { flyerFrom, flyerParam } from "@/lib/flyerLink";
import type { Look } from "@/lib/flyerLook";
import { FlyerEditor } from "./FlyerEditor";
import { FlyerPick } from "./FlyerPick";
import { draftOf, type EventChoice, type PlaceChoice } from "./flyerChoices";

/** Puts a flyer in the page's address, or takes it out, without asking the server for the page again. */
function address(how: "pushState" | "replaceState", d: string | null) {
  const q = new URLSearchParams(window.location.search);
  if (d) q.set("d", d);
  else q.delete("d");
  window.history[how](null, "", `${window.location.pathname}${q.size ? `?${q}` : ""}`);
}

/**
 * The Flyer maker (owner, 15 Nov 2026), in two steps since 27 Dec 2026:
 * choose what it is about, and the flyer comes filled in with everything on
 * it beside it. Both used to be on one long page, the editor below the list.
 *
 * The flyer being made is in the address, so the browser's Back button goes
 * to the choosing, Edit on Posts opens one here, and a reload
 * loses nothing.
 */
export function FlyerMaker({ events, films, today, venue }: { events: EventChoice[]; films: FilmChoice[]; today: string; venue: PlaceChoice | null }) {
  const d = useSearchParams().get("d");
  const start = useMemo(() => (d ? flyerFrom(d) : null), [d]);
  const making = start !== null;
  const [caption, setCaption] = useState<string | null>(null);
  // The colour and size last chosen, for the next one: to begin with, those of the flyer the page was opened on.
  const [look, setLook] = useState<Look>(() => {
    const { theme, format } = draftOf(start ?? {});
    return { theme, format };
  });

  // The flyer from its top, and the list again where it was left.
  const at = useRef<number | null>(null);
  useEffect(() => {
    if (at.current === null) return;
    window.scrollTo(0, making ? 0 : at.current);
  }, [making]);

  return (
    <>
      {/* Kept while a flyer is made, with what was picked, for the way back. */}
      <div hidden={making}>
        <FlyerPick
          events={events}
          films={films}
          today={today}
          venue={venue}
          look={look}
          onMake={(spec, words) => {
            at.current = window.scrollY;
            setCaption(words);
            address("pushState", flyerParam(spec));
          }}
        />
      </div>
      {start ? (
        <FlyerEditor
          start={start}
          words={caption}
          events={events}
          films={films}
          today={today}
          onBack={() => {
            at.current ??= 0;
            address("pushState", null);
          }}
          onChange={(param, next) => {
            address("replaceState", param);
            setLook(next);
          }}
        />
      ) : null}
    </>
  );
}
