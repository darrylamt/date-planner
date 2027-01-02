import { useCallback, useEffect, useState } from "react";
import { Image } from "expo-image";
import { smallPicture } from "./smallPicture";

/*
 * A picture the width of the screen, from the best place to have it: the photo
 * itself when a list has already loaded it, and otherwise one the size of the
 * screen, which the website makes (smallPicture.ts). A place's page and a
 * plan's both open on one.
 */

/** Which address each photo turned out to be best had from. */
const source = new Map<string, string>();

export function useFullPicture(url: string | null, load: boolean, width: 1080 | 1920 = 1920): { uri: string | null; failed: () => void } {
  const [had, setHad] = useState<{ url: string; uri: string } | null>(null);
  const uri = url ? (had?.url === url ? had.uri : (source.get(url) ?? null)) : null;
  useEffect(() => {
    if (!url || !load || uri) return;
    let on = true;
    const use = (kept: boolean) => {
      source.set(url, kept ? url : smallPicture(url, width));
      if (on) setHad({ url, uri: source.get(url)! });
    };
    Image.getCachePathAsync(url).then(
      (path) => use(Boolean(path)),
      () => use(false)
    );
    return () => {
      on = false;
    };
  }, [load, uri, url, width]);
  const failed = useCallback(() => {
    // The website makes the smaller ones. Without it, the photo itself.
    if (!url || source.get(url) === url) return;
    source.set(url, url);
    setHad({ url, uri: url });
  }, [url]);
  return { uri: load ? uri : null, failed };
}
