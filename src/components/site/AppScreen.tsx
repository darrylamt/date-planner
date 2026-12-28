/**
 * A screen from the app, in the look the visitor's own device is in. Real
 * screens, taken from the app itself (public/site/app-…webp), never drawn ones.
 */
export function AppScreen({ name, alt, title, text }: { name: "plan" | "ask" | "split"; alt: string; title?: string; text?: string }) {
  return (
    <figure>
      <span className="s-phone">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/site/app-${name}-light.webp`} alt={alt} width={390} height={780} loading="lazy" className="s-day" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/site/app-${name}-dark.webp`} alt="" width={390} height={780} loading="lazy" className="s-dark" />
      </span>
      {title ? (
        <figcaption>
          <h3 className="s-h3">{title}</h3>
          <p>{text}</p>
        </figcaption>
      ) : null}
    </figure>
  );
}
