"use client";

import { useEffect, useRef, useState } from "react";
import { AdminIcon } from "./AdminIcon";
import { Field } from "./Field";

/** Where a place is, with whatever else was found out on the way. */
export interface Located {
  placeId?: string;
  name?: string;
  address?: string;
  lat: number | null;
  lng: number | null;
  googleMapsUri?: string | null;
  phone?: string | null;
  website?: string | null;
  region?: string | null;
  town?: string | null;
}

const written = (lat: string, lng: string) => (lat && lng ? `${lat}, ${lng}` : "");

/**
 * One box for where it is: a Google Maps link, or the two numbers Maps
 * copies on a right-click. It was two number boxes, a link box and two
 * buttons.
 */
export function PinField({ lat, lng, onPlace, wide }: { lat: string; lng: string; onPlace: (p: Located) => void; wide?: boolean }) {
  const [text, setText] = useState(written(lat, lng));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(written(lat, lng));

  // Found on Google instead: the box says so.
  useEffect(() => {
    asked.current = written(lat, lng);
    setText(asked.current);
  }, [lat, lng]);

  async function read(value: string) {
    const said = value.trim();
    if (!said || said === asked.current) return;
    asked.current = said;
    setError(null);
    const pair = said.match(/^\(?\s*(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/);
    if (!pair && !/^https?:\/\//i.test(said)) return setError("Paste a Google Maps link, or two numbers like 5.6037, -0.1870.");
    if (pair && (Number(pair[1]) < 4 || Number(pair[1]) > 12 || Number(pair[2]) < -4 || Number(pair[2]) > 2)) return setError("That is outside Ghana. Latitude comes first: 5.6037, -0.1870.");
    setBusy(true);
    try {
      const res = await fetch("/api/admin/stays", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-adm-quiet": "1" },
        body: JSON.stringify({ action: "locate", ...(pair ? { lat: Number(pair[1]), lng: Number(pair[2]) } : { link: said }) }),
      });
      const json = (await res.json().catch(() => ({}))) as { place?: Located; error?: string };
      // Two numbers are where it is, whatever else could be found out about them.
      if (json.place) onPlace(json.place);
      else if (pair) onPlace({ lat: Number(pair[1]), lng: Number(pair[2]) });
      else setError(json.error ?? "That link couldn't be read. Paste the numbers instead.");
    } catch {
      if (pair) onPlace({ lat: Number(pair[1]), lng: Number(pair[2]) });
      else setError("That link couldn't be read. Check the connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Field label="Pin" wide={wide} help="Paste a Google Maps link. Or right-click the spot in Google Maps, press the two numbers at the top to copy them, and paste those.">
      <>
        <input
          className="inp"
          aria-label="Pin"
          placeholder="A Google Maps link, or 5.6037, -0.1870"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            // Read at once: nobody expects to press anything after pasting.
            const pasted = e.clipboardData.getData("text").trim();
            if (!/^https?:\/\//i.test(pasted)) return;
            e.preventDefault();
            setText(pasted);
            void read(pasted);
          }}
          onBlur={(e) => void read(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            void read(e.currentTarget.value);
          }}
        />
        {error ? (
          <p className="mt-1.5 text-[13px] text-staletext" role="alert">
            {error}
          </p>
        ) : busy ? (
          <p className="mt-1.5 text-[13px] text-mutedbrown">Finding it…</p>
        ) : lat && lng ? (
          <a href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`} target="_blank" rel="noreferrer" className="mt-1.5 inline-flex w-fit items-center gap-1 text-[13px] font-semibold text-flame">
            See it on the map <AdminIcon name="external" size={13} />
          </a>
        ) : null}
      </>
    </Field>
  );
}
