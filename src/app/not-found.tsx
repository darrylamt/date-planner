import type { Metadata } from "next";
import Link from "next/link";
import { MenuSearch } from "@/components/site/MenuSearch";
import { Site } from "@/components/site/Site";

export const metadata: Metadata = { title: "Page not found | Duro!", robots: { index: false } };

/** An address with nothing behind it: a mistyped link, a place that closed, a plan its owner took down. */
export default function NotFound() {
  return (
    <Site>
      <div className="s-wrap s-lost">
        <h1 className="s-h1">That’s not on the menu</h1>
        <p className="s-lede">Nothing lives at this address any more, or the link lost a letter on its way to you. Looking for somewhere to eat?</p>
        <MenuSearch />
        <p className="s-soft">
          Or go to{" "}
          <Link href="/" prefetch={false} className="s-link">
            the front page
          </Link>{" "}
          or{" "}
          <Link href="/blog" prefetch={false} className="s-link">
            where to go this week
          </Link>
          .
        </p>
      </div>
    </Site>
  );
}
