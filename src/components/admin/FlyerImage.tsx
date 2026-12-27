"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * A flyer as the admin pages show it (owner, 18 Dec 2026: saving one on an
 * iPhone was a chore). Each picture used to sit inside a download link, so a
 * tap on a phone saved it to Files rather than Photos, and press and hold
 * offered the link's menu instead of the picture's.
 *
 * Now the picture is fetched once and kept:
 * - a tap opens it large, outside any link, where press and hold gives
 *   "Save to Photos";
 * - on a phone, Save hands the PNG itself to the share sheet (Save Image,
 *   Instagram, WhatsApp);
 * - on a computer, Download saves the file.
 *
 * The share sheet is opened straight from the tap, with the file already in
 * hand: Safari refuses to share once the tap is a few seconds old, and a
 * flyer takes that long to draw.
 */
export function FlyerImage({
  src,
  name,
  alt,
  aspect,
  label,
  wide = false,
  onDrawn,
  children,
}: {
  /** The PNG's address, /api/flyer?d=…; fetched, never linked. */
  src: string;
  /** The file's name when saved. */
  name: string;
  alt: string;
  /** The picture's shape, as a class: aspect-[4/5], aspect-[9/16], aspect-square. */
  aspect: string;
  /** A line under the picture. */
  label?: string;
  /** Full-width buttons, for the Flyer maker's preview. */
  wide?: boolean;
  /** Told each time a picture comes in how many of its last lines it had no room for. */
  onDrawn?: (leftOff: number) => void;
  /** More buttons beside Save, e.g. Edit. */
  children?: ReactNode;
}) {
  const [shown, setShown] = useState<{ url: string; blob: Blob } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [canShare, setCanShare] = useState(false);
  const [touch, setTouch] = useState(false);
  const urlRef = useRef<string | null>(null);
  const drawn = useRef(onDrawn);
  drawn.current = onDrawn;

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    setFailed(false);
    fetch(src, { signal: ac.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(String(r.status));
        return { blob: await r.blob(), leftOff: Number(r.headers.get("x-left-off")) || 0 };
      })
      .then(({ blob, leftOff }) => {
        const url = URL.createObjectURL(blob);
        const old = urlRef.current;
        urlRef.current = url;
        // The last picture stays up until this one is in, as an <img> would.
        setShown({ url, blob });
        setDataUrl(null);
        setLoading(false);
        drawn.current?.(leftOff);
        if (old) setTimeout(() => URL.revokeObjectURL(old), 2000);
      })
      .catch(() => {
        if (ac.signal.aborted) return;
        setFailed(true);
        setLoading(false);
      });
    return () => ac.abort();
  }, [src, attempt]);

  useEffect(
    () => () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    },
    []
  );

  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    if (!shown) return;
    const file = new File([shown.blob], name, {
      type: shown.blob.type || "image/png",
    });
    setCanShare(typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }));
  }, [shown, name]);

  /*
   * Large, as a data URL: iPhones save a data: picture to Photos from press
   * and hold, which a blob: one has not always done.
   */
  useEffect(() => {
    if (!open || !shown || dataUrl) return;
    const reader = new FileReader();
    reader.onload = () => setDataUrl(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(shown.blob);
  }, [open, shown, dataUrl]);

  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", close);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", close);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  function share() {
    if (!shown) return;
    const file = new File([shown.blob], name, {
      type: shown.blob.type || "image/png",
    });
    // Only the file: with words beside it, the share sheet offers them instead of Save Image.
    navigator.share({ files: [file] }).catch(() => {
      /* closed without choosing, which is fine */
    });
  }

  const sharing = canShare && touch;
  const btn = wide ? "w-full justify-center" : "";

  return (
    <div>
      <div className={`relative overflow-hidden rounded-xl bg-black/5 ring-1 ring-black/10 ${aspect}`}>
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shown.url}
            alt={alt}
            role="button"
            tabIndex={0}
            title="Open it large"
            onClick={() => setOpen(true)}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setOpen(true))}
            className="h-full w-full cursor-zoom-in object-cover"
          />
        ) : null}
        {loading ? <div className="absolute right-2 top-2 rounded-full bg-black/60 px-2 py-0.5 text-[12px] font-semibold text-white">Drawing…</div> : null}
        {failed && !loading ? (
          <div className="absolute inset-0 grid place-items-center p-3 text-center text-[13px]">
            <div>
              This one did not draw.{" "}
              <button type="button" className="font-semibold underline" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {label ? <div className="px-1 pt-1.5 text-[12px] font-semibold">{label}</div> : null}
      <div className={wide ? "mt-2 grid gap-2" : "mt-2 flex flex-wrap gap-2"}>
        {sharing ? (
          <button type="button" className={`btn btnsm ${btn}`} disabled={!shown} onClick={share}>
            Save or share
          </button>
        ) : (
          <a
            href={shown?.url ?? undefined}
            download={name}
            aria-disabled={!shown}
            className={`btn btnsm ${btn} ${shown ? "" : "pointer-events-none opacity-60"}`}
          >
            Download
          </a>
        )}
        {children}
      </div>

      {open && shown
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={alt}
              className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-3 bg-black/90 p-4"
              onClick={() => setOpen(false)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={dataUrl ?? shown.url}
                alt={alt}
                onClick={(e) => e.stopPropagation()}
                className="max-h-[78vh] max-w-full rounded-lg object-contain shadow-2xl"
                style={{
                  WebkitTouchCallout: "default",
                  WebkitUserSelect: "auto",
                }}
              />
              <p className="text-center text-[13px] text-white/80">
                {touch ? "Press and hold the picture to save it to Photos." : "Right-click the picture to copy it, or download it."}
              </p>
              <div className="flex flex-wrap justify-center gap-2" onClick={(e) => e.stopPropagation()}>
                {canShare ? (
                  <button type="button" onClick={share} className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-black">
                    {touch ? "Save or share" : "Share"}
                  </button>
                ) : null}
                <a href={shown.url} download={name} className="rounded-full bg-white/15 px-4 py-2 text-[14px] font-semibold text-white">
                  Download
                </a>
                <button type="button" onClick={() => setOpen(false)} className="rounded-full bg-white/15 px-4 py-2 text-[14px] font-semibold text-white">
                  Close
                </button>
              </div>
            </div>,
            // On the page itself, so no transformed box around the card can hold it in.
            document.body
          )
        : null}
    </div>
  );
}
