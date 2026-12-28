import { groupId, type Chapter, type SheetRow } from "@/lib/menuSheet";
import { Pic } from "./Pic";
import { Fig, figure } from "./Price";

/**
 * The menu itself, printed: chapters, headings, and every dish on a dotted
 * line to its price (lib/menuSheet.ts decides what goes where).
 *
 * Plain HTML with nothing to start up, because some menus are four hundred
 * lines and the phone reading them may be an old one. The bar above it
 * (MenuBar) finds the lines by data-dish, data-group and data-chapter.
 */
export function MenuSheet({ chapters }: { chapters: Chapter[] }) {
  return (
    <div id="menu" className="s-sheet">
      {chapters.map((c) => (
        <section key={c.id} id={c.id} data-chapter className="s-chapter">
          <h2 className="s-h2">{c.title}</h2>
          {c.pictures.length ? (
            <ul className="s-dishes">
              {c.pictures.map((p) => (
                <li key={p.name}>
                  <Pic src={p.url} alt={p.name} sizes="(min-width: 800px) 240px, 180px" />
                  <div className="s-row">
                    <span className="s-list-name">{p.name}</span>
                    <span className="s-dots" aria-hidden />
                    <Fig price={p.price} />
                  </div>
                </li>
              ))}
            </ul>
          ) : null}
          <div className="s-cols">
            {c.groups.map((g, n) => (
              <div key={n} id={chapters.length === 1 && g.title ? groupId(c, g) : undefined} data-group className={`s-group${g.rows.length < 15 ? " s-whole" : ""}`}>
                {g.title || g.sizes.length ? (
                  <div className="s-group-top">
                    {g.title ? <h3 className="s-h3">{g.title}</h3> : <span />}
                    {g.sizes.length ? (
                      <span className="s-sizes" aria-hidden>
                        {g.sizes.map((s) => (
                          <span key={s}>{s}</span>
                        ))}
                      </span>
                    ) : null}
                  </div>
                ) : null}
                <ul>
                  {g.rows.map((r, i) => (
                    <Dish key={`${r.name}-${i}`} r={r} sizes={g.sizes} />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/* The spaces in it are for the bar's box: without them a price runs into the next word ("170Shrimps") and the word is not found. */
function Dish({ r, sizes }: { r: SheetRow; sizes: string[] }) {
  // Two sizes stand on the line; more than that go under it.
  const list = !sizes.length && r.prices.length > 2;
  return (
    <li data-dish className="s-dish">
      <div className="s-row">
        <span className="s-list-name">{`${r.name} `}</span>
        {list ? null : (
          <>
            <span className="s-dots" aria-hidden />
            {sizes.length ? (
              <span className="s-sizes">
                {sizes.map((s) => {
                  const p = r.prices.find((x) => x.label === s);
                  return <span key={s}>{p ? <Sized label={s} price={p.price} quiet /> : null}</span>;
                })}
              </span>
            ) : (
              r.prices.map((p) => <Sized key={p.label ?? ""} label={p.label} price={p.price} />)
            )}
          </>
        )}
      </div>
      {r.note ? <p className="s-dish-note">{` ${r.note} `}</p> : null}
      {list ? (
        <ul className="s-each">
          {r.prices.map((p) => (
            <li key={p.label ?? ""}>
              <Sized label={p.label} price={p.price} />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** "bottle 480". `quiet` when a heading over the column says the size already: then only a screen reader hears it. */
function Sized({ label, price, quiet = false }: { label: string | null; price: number; quiet?: boolean }) {
  return (
    <span className="s-fig">
      {label ? <span className={quiet ? "s-vh" : "s-size"}>{` ${label} `}</span> : null}
      <span className="s-vh">GHS </span>
      {figure(price)}
    </span>
  );
}
