"use client";

import { useEffect, useRef, useState } from "react";
import { fold } from "@/lib/fold";

/** "burgers" is asked of lines that say "burger". */
const one = (w: string) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);

/**
 * The bar that stays at the top while a menu is read: its chapters, the one on
 * screen marked, and a box to find a dish in it.
 *
 * It works on the list that is already on the page (MenuSheet) rather than on
 * a second copy of it: a line that does not match is hidden, and a heading
 * with nothing left under it goes too. A dish is found by its name, by what is
 * in it, and by the heading it stands under ("red" finds the red wines).
 */
export function MenuBar({ chapters, find }: { chapters: { id: string; title: string }[]; find: boolean }) {
  const [now, setNow] = useState(chapters[0]?.id);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<number | null>(null);
  const nav = useRef<HTMLElement>(null);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    // The chapter crossing a line a third of the way down the screen.
    const seen = new IntersectionObserver((all) => all.forEach((e) => e.isIntersecting && setNow(e.target.id)), { rootMargin: "-33% 0px -66% 0px" });
    for (const c of chapters) {
      const el = document.getElementById(c.id);
      if (el) seen.observe(el);
    }
    return () => seen.disconnect();
  }, [chapters]);

  useEffect(() => {
    const el = nav.current;
    const tab = el?.querySelector<HTMLElement>("[aria-current]");
    if (el && tab) el.scrollTo({ left: tab.offsetLeft - el.offsetLeft - 24, behavior: "smooth" });
  }, [now]);

  useEffect(() => {
    const asked = words(q).map(one);
    let n = 0;
    document.querySelectorAll<HTMLElement>("[data-chapter]").forEach((chapter) => {
      let inChapter = 0;
      const title = chapter.querySelector("h2")?.textContent ?? "";
      chapter.querySelectorAll<HTMLElement>("[data-group]").forEach((group) => {
        let inGroup = 0;
        const under = `${title} ${group.querySelector("h3")?.textContent ?? ""}`;
        group.querySelectorAll<HTMLElement>("[data-dish]").forEach((dish) => {
          const text = ` ${words(`${dish.textContent} ${under}`).join(" ")}`;
          dish.hidden = !asked.every((w) => text.includes(` ${w}`));
          if (!dish.hidden) inGroup++;
        });
        group.hidden = !inGroup;
        inChapter += inGroup;
      });
      chapter.hidden = !inChapter;
      n += inChapter;
    });
    setFound(asked.length ? n : null);
  }, [q]);

  function type(next: string) {
    // The first letter typed goes back to the top of the list: what is found starts there.
    if (!q && next) document.getElementById("menu")?.scrollIntoView();
    setQ(next);
  }
  function toggle() {
    if (open) {
      setQ("");
      setOpen(false);
      return;
    }
    setOpen(true);
    requestAnimationFrame(() => box.current?.focus());
  }

  return (
    <>
      <div className={`s-bar${open ? " s-bar-open" : ""}`}>
        <div className="s-wrap s-bar-in">
          <nav ref={nav} aria-label="On this menu" className="s-tabs">
            {chapters.map((c) => (
              <a key={c.id} href={`#${c.id}`} aria-current={now === c.id ? "true" : undefined}>
                {c.title}
              </a>
            ))}
          </nav>
          {find ? (
            <>
              <input
                ref={box}
                type="search"
                className="s-input"
                aria-label="Find a dish on this menu"
                placeholder="Find a dish"
                autoComplete="off"
                enterKeyHint="search"
                value={q}
                onChange={(e) => type(e.target.value)}
                onKeyDown={(e) => (e.key === "Escape" && open ? toggle() : e.key === "Enter" && box.current?.blur())}
              />
              <button type="button" className="s-bar-btn" aria-expanded={open} aria-label={open ? "Stop looking" : "Find a dish"} onClick={toggle}>
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                  {open ? (
                    <path d="m6 6 12 12M18 6 6 18" />
                  ) : (
                    <>
                      <circle cx="11" cy="11" r="6.5" />
                      <path d="m16 16 4.5 4.5" />
                    </>
                  )}
                </svg>
              </button>
            </>
          ) : null}
        </div>
      </div>
      <p role="status" className={found === 0 ? "s-wrap s-none" : "s-vh"}>
        {found == null ? "" : found === 0 ? `Nothing on this menu says “${q.trim()}”.` : `${found} found`}
      </p>
    </>
  );
}
