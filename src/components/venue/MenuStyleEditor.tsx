"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { PosterUpload } from "@/components/planner/PosterUpload";
import { poster } from "@/components/site/fonts";
import { ACCENTS, palette, type MenuStyle } from "@/lib/menuStyle";

/** Our headline face, as the page sets it (.s-poster in components/site/site.css). */
const HEADLINE = { fontFamily: "var(--font-poster), var(--font-sans), sans-serif", fontStretch: "75%", fontWeight: 800, letterSpacing: "-0.026em" } as const;

/*
 * How a venue's public menu page looks (0111): logo, cover photo, light or
 * dark and an accent colour, with a live preview. The lettering is ours on
 * every page, so there is nothing to choose there (owner, 28 Dec 2026).
 * Used in the venue portal (Menu → Menu page look) and in the admin.
 */
export function MenuStyleEditor({ venueId, venueName, initial, menuHref }: { venueId: string; venueName: string; initial: MenuStyle; menuHref: string }) {
  const [s, setS] = useState<MenuStyle>(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const set = <K extends keyof MenuStyle>(k: K, val: MenuStyle[K]) => setS((cur) => ({ ...cur, [k]: val }));
  const c = palette(s);

  async function save() {
    setBusy(true);
    setNote(null);
    const supabase = createClient();
    const { data: auth } = await supabase.auth.getUser();
    const { error } = await supabase.from("venue_menu_style").upsert(
      {
        venue_id: venueId,
        logo_url: s.logo_url || null,
        cover_url: s.cover_url || null,
        theme: s.theme,
        accent: s.accent.toUpperCase(),
        updated_at: new Date().toISOString(),
        updated_by: auth.user?.id ?? null,
      },
      { onConflict: "venue_id" }
    );
    setBusy(false);
    setNote(
      error
        ? { ok: false, text: /relation|does not exist/i.test(error.message) ? "Menu page styles aren't switched on yet. Try again later." : "Couldn't save. Refresh and try again." }
        : { ok: true, text: "Saved. Your menu page shows it within a day; open it to check." }
    );
  }

  const label = "text-[13px] font-bold uppercase tracking-[0.08em] text-[var(--p-muted)]";
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="grid gap-6">
        <section className="pl-card grid gap-4 p-5">
          <div className={label}>Logo</div>
          <div className="max-w-[220px]">
            <PosterUpload value={s.logo_url ?? ""} onChange={(u) => set("logo_url", u || null)} folder="venues" label="Add your logo" hint="Square PNG or JPEG works best, up to 5 MB." aspect="aspect-square" />
          </div>
          <div className={label}>Cover photo</div>
          <PosterUpload value={s.cover_url ?? ""} onChange={(u) => set("cover_url", u || null)} folder="venues" label="Add a cover photo" hint="A wide photo of the place or a signature dish. Without one we use your main photo." aspect="aspect-[16/7]" />
        </section>

        <section className="pl-card grid gap-4 p-5">
          <div className={label}>Page</div>
          <div className="flex gap-2">
            {(["light", "dark"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => set("theme", t)}
                className={`h-11 flex-1 rounded-xl border-2 px-4 text-[15px] font-bold ${s.theme === t ? "border-[var(--p-ink)]" : "border-[var(--p-line)]"}`}
                style={{ background: t === "light" ? "#FAF6F1" : "#140D10", color: t === "light" ? "#24170F" : "#F6ECEF" }}
              >
                {t === "light" ? "Light" : "Dark"}
              </button>
            ))}
          </div>

          <div className={label}>Accent colour</div>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a}
                type="button"
                aria-label={`Accent ${a}`}
                onClick={() => set("accent", a)}
                className="h-10 w-10 rounded-full"
                style={{ background: a, outline: s.accent.toUpperCase() === a ? "3px solid var(--p-ink)" : "none", outlineOffset: 2 }}
              />
            ))}
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-full border border-[var(--p-line)] px-3 text-[14px] font-semibold">
              <input type="color" value={s.accent} onChange={(e) => set("accent", e.target.value)} className="h-6 w-6 cursor-pointer border-0 bg-transparent p-0" />
              Your own
            </label>
          </div>
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={save} disabled={busy} className="pl-btn h-12 rounded-xl bg-[var(--p-ink)] px-6 text-[15px] font-bold text-white disabled:opacity-60">
            {busy ? "Saving…" : "Save"}
          </button>
          <a href={menuHref} target="_blank" rel="noopener" className="h-12 rounded-xl border border-[var(--p-line)] px-5 text-[15px] font-bold leading-[48px]">
            Open your menu page
          </a>
          {note ? <span className={`text-[14px] font-semibold ${note.ok ? "text-emerald-700" : "text-red-700"}`}>{note.text}</span> : null}
        </div>
      </div>

      {/* Live preview: the top of the page as a phone shows it (app/menu/[id]). */}
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <div className={`${label} mb-2`}>Preview</div>
        <div className={`${poster.variable} grid gap-4 overflow-hidden rounded-[24px] border border-[var(--p-line)] p-5`} style={{ background: c.bg, color: c.ink }}>
          <div className="flex items-center gap-2.5 text-[21px] leading-tight" style={HEADLINE}>
            {s.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.logo_url} alt="" className="h-9 w-9 rounded-[10px] object-cover" />
            ) : null}
            {venueName}
          </div>
          {s.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={s.cover_url} alt="" className="aspect-video w-full rounded-[22px] object-cover" />
          ) : null}
          <div className="text-[40px] leading-[0.96]" style={HEADLINE}>
            {venueName} menu
          </div>
          <div className="flex items-center gap-1 border-b pb-3 text-[15px] font-semibold" style={{ borderColor: c.line, color: c.muted }}>
            <span className="rounded-full px-3.5 py-1.5" style={{ background: c.ink, color: c.bg }}>
              Mains
            </span>
            <span className="px-3 py-1.5">Sides</span>
            <span className="px-3 py-1.5">Drinks</span>
          </div>
          <div className="text-[30px] leading-none" style={HEADLINE}>
            Mains
          </div>
          {[
            { n: "Grilled tilapia", d: "With banku and pepper", p: "180" },
            { n: "Jollof rice", d: "With chicken or beef", p: "120" },
          ].map((x) => (
            <div key={x.n}>
              <div className="flex items-baseline gap-2 text-[16px] font-bold">
                {x.n}
                <span aria-hidden className="flex-1 -translate-y-1 border-b-2 border-dotted border-current opacity-40" />
                {x.p}
              </div>
              <div className="text-[14px]" style={{ color: c.muted }}>
                {x.d}
              </div>
            </div>
          ))}
          <span className="rounded-full py-3 text-center text-[15px] font-bold" style={{ background: c.accent, color: c.onAccent }}>
            Plan a night here
          </span>
        </div>
      </aside>
    </div>
  );
}
