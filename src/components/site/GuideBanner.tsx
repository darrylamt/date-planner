import Link from "next/link";
import { FEATURED_GUIDE, guidePath } from "@/lib/guides";

/** The day trip, as one large picture that leads to it. The picture is Wikimedia's, credited below; its own server resizes it. */
export function GuideBanner() {
  return (
    <section className="s-sec">
      <Link href={guidePath(FEATURED_GUIDE)} prefetch={false} className="s-banner">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={FEATURED_GUIDE.hero.uri} alt="" loading="lazy" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} />
        <div>
          <h2 className="s-h2">{FEATURED_GUIDE.title}</h2>
          <p>{FEATURED_GUIDE.teaser}. The border, the market, the beach and what each part costs.</p>
        </div>
      </Link>
      <p className="s-credit" style={{ marginTop: 8 }}>
        {FEATURED_GUIDE.hero.credit}
      </p>
    </section>
  );
}
