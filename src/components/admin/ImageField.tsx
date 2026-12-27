"use client";

import { useRef, useState } from "react";
import { AdminIcon } from "./AdminIcon";

/*
 * The venue portal's own upload on its pages, the admin's everywhere else.
 * This field is shared by both, and the portal used to post to the admin
 * route, which refuses anybody who is not an admin: a venue or planner could
 * paste a link but never upload a file.
 */
const uploadEndpoint = () =>
  typeof window !== "undefined" && window.location.pathname.startsWith("/venue") ? "/api/venue/upload" : "/api/admin/upload";

/**
 * A picture, entered either way.
 *
 * Every image in the admin has been a bare text box holding somebody else's
 * URL. That is genuinely the right answer some of the time, a venue's own site
 * has the best photograph of it, and pasting the link is two seconds. It is
 * the wrong answer for the poster for Saturday's event, which exists as a
 * picture on a phone and has no URL to paste at all.
 *
 * So both, in one control, with the preview doing the work of telling you
 * which you got. The box stays editable after an upload, because the URL a
 * file lands at is a fact worth being able to see and copy.
 */
export function ImageField({
  label,
  value,
  onChange,
  folder,
  hint,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  /** Sorts uploads in storage: "venues", "events", "gifts". */
  folder: string;
  hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /*
   * Reset on every new src. Without it a broken URL stays marked broken after
   * being replaced with a good one, because the img element only fires onError
   * again if it actually tries to load again.
   */
  const [broken, setBroken] = useState(false);
  /** The link itself, for pasting one or copying it. */
  const [linking, setLinking] = useState(false);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("folder", folder);
      const res = await fetch(uploadEndpoint(), { method: "POST", body });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "That did not upload.");
        return;
      }
      setBroken(false);
      onChange(data.url as string);
    } catch {
      setError("That did not upload. Check your connection.");
    } finally {
      setBusy(false);
      // So picking the same file twice in a row still fires onChange.
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      {label ? <div className="flbl">{label}</div> : null}
      <div className="flex items-start gap-3">
        {/* The preview is the answer to "did that work", so it is always here. */}
        <button type="button" className="adm-thumb" data-empty={value && !broken ? undefined : ""} disabled={busy} aria-label={value ? "Change the picture" : "Upload a picture"} onClick={() => input.current?.click()}>
          {value && !broken ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" onError={() => setBroken(true)} />
          ) : (
            <AdminIcon name={broken ? "alert" : "camera"} size={20} />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" className="btn2 btnsm" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? "Uploading…" : value ? "Change it" : "Upload"}
            </button>
            <button type="button" className="adm-quiet" aria-expanded={linking} onClick={() => setLinking((l) => !l)}>
              {value ? "Link" : "Paste a link"}
            </button>
            {value ? (
              <button
                type="button"
                className="adm-quiet"
                onClick={() => {
                  setBroken(false);
                  onChange("");
                }}
              >
                Remove
              </button>
            ) : null}
          </div>
          {linking ? (
            <input
              className="inp mt-2 w-full"
              aria-label="Link to the picture"
              placeholder="https://"
              value={value}
              onChange={(e) => {
                setBroken(false);
                onChange(e.target.value);
              }}
            />
          ) : null}
          {error ? (
            <p className="mt-1.5 text-[13px] font-semibold text-staletext" role="alert">
              {error}
            </p>
          ) : broken ? (
            <p className="mt-1.5 text-[13px] text-staletext">That picture won&apos;t load. Try another.</p>
          ) : hint ? (
            <p className="mt-1.5 text-[12.5px] text-mutedbrown">{hint}</p>
          ) : null}
        </div>
      </div>

      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </div>
  );
}

/**
 * The pictures after the first one.
 *
 * Kept as a list rather than a repeated ImageField because the order is the
 * order they appear on the stop card, so moving one has to be possible, and a
 * column of identical boxes gives no way to say which is second.
 */
export function ImageListField({
  label,
  values,
  onChange,
  folder,
  hint,
}: {
  label: string;
  values: string[];
  onChange: (urls: string[]) => void;
  folder: string;
  hint?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function uploadMany(files: FileList) {
    setBusy(true);
    setError(null);
    const added: string[] = [];
    try {
      // One at a time. The limit here is somebody's upload speed in Accra, not
      // the server, and five parallel requests on a slow connection fail
      // together rather than five times faster.
      for (const file of Array.from(files)) {
        const body = new FormData();
        body.append("file", file);
        body.append("folder", folder);
        const res = await fetch(uploadEndpoint(), { method: "POST", body });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error ?? "One of those did not upload.");
          break;
        }
        added.push(data.url as string);
      }
    } catch {
      setError("That did not upload. Check your connection.");
    } finally {
      // Whatever did land is kept: losing four good uploads because the fifth
      // was a PDF is the sort of thing that makes people stop uploading.
      if (added.length) onChange([...values, ...added]);
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  /** A link being pasted, or null when nobody is pasting one. */
  const [link, setLink] = useState<string | null>(null);
  function addLink() {
    if (!link?.trim()) return;
    onChange([...values, link.trim()]);
    setLink(null);
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= values.length) return;
    const next = [...values];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  }

  return (
    <div>
      {label ? <div className="flbl">{label}</div> : null}
      <div className="adm-thumbs">
        {values.map((url, i) => (
          <div key={i}>
            <div className="adm-thumb" data-empty={url ? undefined : ""}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {url ? <img src={url} alt="" /> : <AdminIcon name="image" size={20} />}
            </div>
            <div className="mt-1 flex items-center justify-center">
              <button type="button" className="adm-icon-btn !h-8 !w-8" aria-label={`Move picture ${i + 1} earlier`} disabled={i === 0} onClick={() => move(i, i - 1)}>
                <AdminIcon name="back" size={15} />
              </button>
              <button type="button" className="adm-icon-btn !h-8 !w-8" aria-label={`Remove picture ${i + 1}`} onClick={() => onChange(values.filter((_, j) => j !== i))}>
                <AdminIcon name="x" size={15} />
              </button>
              <button type="button" className="adm-icon-btn !h-8 !w-8" aria-label={`Move picture ${i + 1} later`} disabled={i === values.length - 1} onClick={() => move(i, i + 1)}>
                <AdminIcon name="arrow" size={15} />
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="adm-thumb" data-empty="" disabled={busy} onClick={() => input.current?.click()}>
          <AdminIcon name="plus" size={20} />
          <span>{busy ? "Uploading…" : "Add pictures"}</span>
        </button>
      </div>

      <div className="mt-2">
        {link === null ? (
          <button type="button" className="adm-quiet !px-0 hover:!bg-transparent" onClick={() => setLink("")}>
            Paste a link instead
          </button>
        ) : (
          <div className="flex max-w-[520px] gap-2">
            <input
              className="inp min-w-0 flex-1"
              aria-label="Link to a picture"
              placeholder="https://"
              autoFocus
              value={link}
              onChange={(e) => setLink(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                addLink();
              }}
            />
            <button type="button" className="btn2 !h-[38px] px-4" disabled={!link.trim()} onClick={addLink}>
              Add
            </button>
          </div>
        )}
        {error ? (
          <p className="mt-1.5 text-[13px] font-semibold text-staletext" role="alert">
            {error}
          </p>
        ) : hint ? (
          <p className="mt-1.5 text-[12.5px] text-mutedbrown">{hint}</p>
        ) : null}
      </div>

      <input
        ref={input}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;
          if (files?.length) void uploadMany(files);
        }}
      />
    </div>
  );
}
