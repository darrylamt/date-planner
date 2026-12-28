import type { ReactNode } from "react";

/** "1,240", and "12.50" where a menu says so. The currency is said once on a page (or by the reader below), not on every line. */
export const figure = (n: number) => n.toLocaleString("en-GH", Number.isInteger(n) ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The price itself: a plain figure to the eye, "GHS 150" to a screen reader and to search. */
export function Fig({ price, free = "free" }: { price: number; free?: string }) {
  return price > 0 ? (
    <span className="s-fig">
      <span className="s-vh">GHS </span>
      {figure(price)}
    </span>
  ) : (
    <span className="s-fig">{free}</span>
  );
}

/** A thing, dots, and what it costs, as a menu sets it. */
export function PriceRow({ children, price, fig, as: Tag = "div", className = "" }: { children: ReactNode; price?: number | null; fig?: ReactNode; as?: "div" | "li"; className?: string }) {
  const end = fig ?? (price != null ? <Fig price={price} /> : null);
  return (
    <Tag className={`s-row ${className}`}>
      <span>{children}</span>
      {end ? (
        <>
          <span className="s-dots" aria-hidden />
          {end}
        </>
      ) : null}
    </Tag>
  );
}
