import Link from "next/link";
import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { slugify } from "@/lib/menuPage";
import { Site } from "./Site";

/** One part of a long text, with a heading the list at the top can jump to. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section id={slugify(title)}>
      <h2 className="s-h2">{title}</h2>
      {children}
    </section>
  );
}

/**
 * A long text that has to be read rather than looked at: the privacy policy
 * and the terms. Its parts are listed first (down the side on a computer,
 * where the list stays while the text moves), because most people come for
 * one of them.
 *
 * In the quiet frame and without Get the app: the app opens both of these.
 */
export function Legal({ title, updated, other, children }: { title: string; updated: string; other: { href: string; label: string }; children: ReactNode }) {
  const parts = Children.toArray(children).filter((c): c is ReactElement<{ title: string }> => isValidElement(c) && c.type === Part);
  return (
    <Site frame="quiet" action={null}>
      <div className="s-wrap">
        <header className="s-top">
          <h1 className="s-h1">{title}</h1>
          <p className="s-note">Last updated {updated}</p>
        </header>
        <div className="s-legal">
          <nav aria-label="On this page">
            <ul>
              {parts.map((p) => (
                <li key={p.props.title}>
                  <a href={`#${slugify(p.props.title)}`}>{p.props.title}</a>
                </li>
              ))}
              <li>
                <Link href={other.href} prefetch={false}>
                  {other.label}
                </Link>
              </li>
            </ul>
          </nav>
          <div className="s-legal-text">{children}</div>
        </div>
      </div>
    </Site>
  );
}
