import { useEffect, useState } from "react";
import { Image } from "expo-image";
import { smallPicture } from "./smallPicture";

/*
 * How wide a picture is for its height, before the whole of it has come. An
 * event's poster is shown whole and its photo fills the screen, and the page
 * is a different colour for each, so which it is has to be known before the
 * page is drawn. The smallest version of a picture has the same shape and is
 * a few KB.
 */

const shapes = new Map<string, number>();
/** Nobody waits longer than this for it. */
const PATIENCE = 900;

export const keepShape = (url: string, shape: number) => void (shape > 0 && shapes.set(url, shape));
export const shapeSeen = (url: string): number | null => shapes.get(url) ?? null;

/** Undefined while it is being found out, and null when it could not be. */
export function useShape(url: string | null): number | null | undefined {
  const [found, setFound] = useState<{ url: string; shape: number | null } | null>(null);
  const shape = url ? (shapes.get(url) ?? (found?.url === url ? found.shape : undefined)) : null;
  const looking = shape === undefined;
  useEffect(() => {
    if (!url || !looking) return;
    let on = true;
    const done = (s: number | null) => {
      if (s) shapes.set(url, s);
      if (on) setFound({ url, shape: s });
    };
    const late = setTimeout(() => done(null), PATIENCE);
    Image.loadAsync({ uri: smallPicture(url, 128) }).then(
      (p) => (clearTimeout(late), done(p.width / p.height)),
      () => (clearTimeout(late), done(null))
    );
    return () => {
      on = false;
      clearTimeout(late);
    };
  }, [url, looking]);
  return shape;
}
