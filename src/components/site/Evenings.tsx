import Link from "next/link";
import type { Bill } from "@/lib/evening";
import { Pic } from "./Pic";
import { Fig, figure } from "./Price";

/**
 * An evening as Duro! would hand it over: the hours, the orders, the rides
 * and what it comes to. Who is going is chosen with radio buttons and shown
 * by the stylesheet, so it works before (and without) any script.
 */
export function Evenings({ bills }: { bills: Bill[] }) {
  if (!bills.length) return null;
  return (
    <section className="s-bills" aria-label="Three outings, with their prices">
      {bills.length > 1 ? (
        <fieldset className="s-who">
          <legend className="s-vh">Who is going out?</legend>
          {bills.map((b, i) => (
            <label key={b.key}>
              <input type="radio" name="who" value={b.key} defaultChecked={i === 0} />
              <span>{b.who}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      {bills.map((b, i) => (
        <article key={b.key} className="s-bill" data-key={b.key} aria-label={b.title}>
          <div className="s-hours" tabIndex={0} role="group" aria-label={`${b.title}, hour by hour`}>
            {b.stops.map((s, n) => (
              <div key={s.what} className={`s-hour s-sky s-sky-${s.sky}`}>
                <p className="s-poster s-clock">
                  {s.at}
                  <small>{s.half}</small>
                </p>
                <Pic src={s.image} alt={s.name} sizes="(min-width: 900px) 350px, 300px" priority={i === 0 && n === 0} />
                <h3 className="s-h3">{s.href ? <Link href={s.href} prefetch={false}>{s.what}</Link> : s.what}</h3>
                <p className="s-hour-at">{s.area}</p>
                <ul>
                  {s.lines.map((l) => (
                    <li key={l.label} className="s-row">
                      <span>{l.label}</span>
                      <span className="s-dots" aria-hidden />
                      <Fig price={l.price} />
                    </li>
                  ))}
                </ul>
                {s.ride ? (
                  <p className="s-row s-ride">
                    <span>
                      {s.ride.cars > 1 ? `${s.ride.cars} rides` : "Ride"} to {s.ride.to}, {s.ride.mins} min
                    </span>
                    <span className="s-dots" aria-hidden />
                    <Fig price={s.ride.price} />
                  </p>
                ) : null}
              </div>
            ))}
          </div>
          <div className="s-sum">
            <p className="s-row s-poster">
              <span>{b.title}</span>
              <span className="s-dots" aria-hidden />
              <span className="s-fig">
                <small>GHS</small>
                {figure(b.total)}
              </span>
            </p>
            <p className="s-row">
              <span>Left over from {figure(b.budget)}</span>
              <span className="s-dots" aria-hidden />
              <Fig price={b.budget - b.total} free="0" />
            </p>
          </div>
        </article>
      ))}
    </section>
  );
}
