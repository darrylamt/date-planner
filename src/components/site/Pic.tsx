"use client";

import Image from "next/image";
import { useState } from "react";

/*
 * Hosts next.config.mjs lets the image service resize. A picture from anywhere
 * else (a poster link pasted by a planner) is shown as it is rather than
 * through the service, which refuses unlisted hosts with a broken image.
 */
const RESIZABLE = /(^|\.)supabase\.co$|^images\.unsplash\.com$|^res\.cloudinary\.com$/i;
const resizable = (src: string) => {
  try {
    return RESIZABLE.test(new URL(src).hostname);
  } catch {
    return true;
  }
};

/** A photo filling its frame (.s-pic). One that is missing or won't load leaves the frame's own colour, never a broken picture. */
export function Pic({ src, alt, sizes, priority = false, className = "" }: { src: string | null | undefined; alt: string; sizes: string; priority?: boolean; className?: string }) {
  const [gone, setGone] = useState(false);
  return (
    <div className={`s-pic ${className}`}>
      {src && !gone ? <Image src={src} alt={alt} fill sizes={sizes} priority={priority} unoptimized={!resizable(src)} onError={() => setGone(true)} /> : null}
    </div>
  );
}
