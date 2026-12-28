import QRCode from "qrcode";
import type { ComponentProps } from "react";
import { StoreButton } from "@/components/StoreButton";

/**
 * Apple's badge, and beside it on a computer a code to point an iPhone's
 * camera at: a badge clicked on a laptop opens a page about the app on a
 * laptop, which is not where the app goes. The code carries the same campaign.
 *
 * With `page`, the tap is counted by us too (share_events); without it, only
 * by App Store Connect, under the link's campaign.
 *
 * `qr` as an address is what the code carries instead of the store: on
 * something shared, the page itself, so the phone lands on the same thing.
 */
export async function StoreBadge({ href, page, slug, qr = false }: { href: string; page?: ComponentProps<typeof StoreButton>["page"]; slug?: string; qr?: boolean | string }) {
  const code = qr ? await QRCode.toString(typeof qr === "string" ? qr : href, { type: "svg", errorCorrectionLevel: "L", margin: 0, color: { dark: "#0b0b0f", light: "#0000" } }).catch(() => null) : null;
  // eslint-disable-next-line @next/next/no-img-element
  const badge = <img src="/app-store-badge.svg" alt="Download Duro! on the App Store" width={168} height={56} />;
  return (
    <div className="s-get">
      {page ? (
        <StoreButton href={href} page={page} slug={slug} className="s-badge">
          {badge}
        </StoreButton>
      ) : (
        <a href={href} target="_blank" rel="noopener" className="s-badge">
          {badge}
        </a>
      )}
      {code ? (
        <div className="s-qr">
          <span aria-hidden dangerouslySetInnerHTML={{ __html: code }} />
          <span>
            Or point your
            <br />
            iPhone here
          </span>
        </div>
      ) : null}
    </div>
  );
}
