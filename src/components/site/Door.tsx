import type { ReactNode } from "react";
import type { Sky } from "@/lib/sky";

/**
 * Somewhere to sign in: what it is for, on a sky, and the form beside it (under
 * it on a phone). No hooks in it, so a form that changes its own heading (sign
 * in, new account, lost password) can draw it from the browser.
 */
export function Door({ sky, top, title, say, above, below, children }: { sky: Sky; top?: ReactNode; title: ReactNode; say?: ReactNode; above?: ReactNode; below?: ReactNode; children: ReactNode }) {
  return (
    <div className="s-wrap s-door">
      <div className="s-door-day">
        {above}
        <section className={`s-sky s-sky-${sky} s-door-own`}>
          {top}
          <div>
            <h1 className="s-h1">{title}</h1>
            {say ? <p>{say}</p> : null}
          </div>
        </section>
        {below}
      </div>
      <div className="s-door-form">{children}</div>
    </div>
  );
}
