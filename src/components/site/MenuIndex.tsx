"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { compact, fold } from "@/lib/fold";
import { Fig } from "./Price";

export type MenuPlace = { href: string; name: string; area: string; town: string; price: number | null; serves: string };
export type MenuSection = { id: string; name: string; places: MenuPlace[] };
type Chain = { href: string; name: string; branches: number };

const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter(Boolean);
/** "burgers" is asked of menus that say "burger". */
const one = (w: string) => (w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);

/**
 * The menus page's list: the areas in large letters, every place under its
 * own, and a box that looks through all of them by name, by area or by what
 * is on the menu.
 *
 * Everything is in the page before any script runs, so Google and a slow
 * phone both get the whole list. What is typed goes into the address, so
 * coming back from a menu comes back to the same search.
 */
export function MenuIndex({ sections, chains }: { sections: MenuSection[]; chains: Chain[] }) {
  const [typed, setTyped] = useState("");
  const q = useDeferredValue(typed.trim());

  useEffect(() => {
    setTyped(new URLSearchParams(location.search).get("q")?.slice(0, 60) ?? "");
  }, []);

  function type(next: string) {
    setTyped(next);
    const url = new URL(location.href);
    if (next.trim()) url.searchParams.set("q", next.trim());
    else url.searchParams.delete("q");
    history.replaceState(history.state, "", url);
  }

  const index = useMemo(
    () => sections.flatMap((s) => s.places).map((p) => ({ p, name: ` ${words(p.name).join(" ")}`, run: compact(p.name), at: ` ${words(`${p.area} ${p.town}`).join(" ")}`, serves: ` ${words(p.serves).join(" ")}` })),
    [sections]
  );
  const found = useMemo(() => {
    const asked = words(q).map(one);
    if (!asked.length) return null;
    const run = compact(q);
    // Called that; then there, or serving it, cheapest first.
    const called = index.filter((x) => asked.every((w) => x.name.includes(` ${w}`)) || (run.length > 2 && x.run.includes(run)));
    const has = new Set(called.map((x) => x.p.href));
    const rest = index
      .filter((x) => !has.has(x.p.href) && asked.every((w) => `${x.name}${x.at}${x.serves}`.includes(` ${w}`)))
      .sort((a, b) => (a.p.price ?? 1e9) - (b.p.price ?? 1e9) || a.p.name.localeCompare(b.p.name));
    return [...called, ...rest].map((x) => x.p);
  }, [index, q]);

  return (
    <>
      <form className="s-search" role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="q" className="s-vh">
          A place, an area or a dish
        </label>
        <input id="q" name="q" type="search" className="s-input" placeholder="A place, an area or a dish" autoComplete="off" enterKeyHint="search" value={typed} onChange={(e) => type(e.target.value)} />
      </form>
      {found ? (
        <section aria-live="polite" className="s-found">
          <h2 className="s-h3">{found.length ? `${found.length} ${found.length === 1 ? "place" : "places"}` : "Nothing by that name yet"}</h2>
          {found.length ? (
            <ul className="s-cols">
              {found.map((p) => (
                <PlaceRow key={p.href} p={p} where />
              ))}
            </ul>
          ) : (
            <p className="s-soft">
              Know the place?{" "}
              <a className="s-link" href={`mailto:hello@duroplans.com?subject=${encodeURIComponent(`Please add ${q}`)}`}>
                Tell us
              </a>{" "}
              and we’ll ask them for their menu.
            </p>
          )}
        </section>
      ) : (
        <>
          <nav aria-label="Areas" className="s-poster s-index">
            {sections.map((s) => (
              <a key={s.id} href={`#${s.id}`}>
                {s.name}
                <small>{s.places.length}</small>
              </a>
            ))}
          </nav>
          {sections.map((s) => (
            <section key={s.id} id={s.id} className="s-area">
              <h2 className="s-h2">{s.name}</h2>
              <ul className="s-cols">
                {s.places.map((p) => (
                  <PlaceRow key={p.href} p={p} />
                ))}
              </ul>
            </section>
          ))}
          {chains.length ? (
            <section className="s-area">
              <h2 className="s-h2">More than one branch</h2>
              <ul className="s-cols">
                {chains.map((c) => (
                  <li key={c.href}>
                    <Link href={c.href} prefetch={false} className="s-row s-place">
                      <span className="s-list-name">
                        {c.name}
                        <span className="s-vh"> menu</span>
                      </span>
                      <span className="s-dots" aria-hidden />
                      <span className="s-note">{c.branches} branches</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}
    </>
  );
}

function PlaceRow({ p, where = false }: { p: MenuPlace; where?: boolean }) {
  return (
    <li>
      <Link href={p.href} prefetch={false} className="s-row s-place">
        <span>
          <span className="s-list-name">
            {p.name}
            <span className="s-vh"> menu</span>
          </span>
          {where && p.area ? <span className="s-note"> {p.area}</span> : null}
        </span>
        {p.price != null ? (
          <>
            <span className="s-dots" aria-hidden />
            <Fig price={p.price} />
          </>
        ) : null}
      </Link>
    </li>
  );
}
