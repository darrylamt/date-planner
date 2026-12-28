import { ImageResponse } from "next/og";
import { figure } from "@/components/site/Price";
import { isMeName, readBill } from "@/lib/billLink";
import { OG_WORDMARK, OG_WORDMARK_INK } from "@/lib/brandImages";
import { PICTURE, pictureFaces, SKY_PAINT } from "@/lib/sharePicture";
import { ellipsize, fitText } from "@/lib/textFit";

export const alt = "A bill split on Duro!";
export const size = PICTURE;
export const contentType = "image/png";

/**
 * What the bill looks like in the group chat before anybody taps: whose it
 * is and who paid, and beside it each name with their share, as the page has
 * them. The preview is most of what a share is, so it is of use on its own.
 */
export default async function Image({ params }: { params: { code: string } }) {
  const bill = readBill(params.code);
  const faces = await pictureFaces();
  const night = SKY_PAINT.night;

  if (!bill) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: night.to }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={OG_WORDMARK} width={420} height={153} />
        </div>
      ),
      { ...size, fonts: faces.list }
    );
  }

  const shown = (n: string) => (isMeName(n) ? "The sender" : n);
  const title = fitText(bill.t || "The bill", { face: faces.poster, width: 500, max: 104, min: 54, lines: 3, balance: true });
  // Seven lines fit beside the total. A bigger table says how many more there are.
  const rows = bill.p.length > 7 ? bill.p.slice(0, 6) : bill.p;
  const more = bill.p.length - rows.length;
  const poster = { fontFamily: faces.posterFamily, fontWeight: 800 as const };
  // The renderer has no dotted border, so the dots are full stops, cut off where the figure begins.
  const dots = <div style={{ display: "flex", flex: 1, margin: "0 12px", overflow: "hidden", whiteSpace: "nowrap", letterSpacing: 4, color: "rgba(245,243,255,0.42)" }}>{".".repeat(60)}</div>;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: "#ffffff", color: "#0b0b0f", fontFamily: faces.textFamily, fontWeight: 700 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600, padding: "50px 40px 48px 60px" }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={OG_WORDMARK_INK} width={150} height={55} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            {title.lines.map((line) => (
              <div key={line} style={{ display: "flex", ...poster, fontSize: title.size, lineHeight: 0.98, letterSpacing: -0.03 * title.size, whiteSpace: "nowrap" }}>
                {line}
              </div>
            ))}
            <div style={{ display: "flex", marginTop: 24, fontSize: 36, lineHeight: 1.3 }}>{ellipsize(`${shown(bill.p[bill.w][0])} paid.`, 36, faces.bold, 500)}</div>
            <div style={{ display: "flex", fontSize: 36, lineHeight: 1.3 }}>Find your name.</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 600, padding: "0 56px 0 48px", backgroundImage: `linear-gradient(180deg, ${night.from}, ${night.to})`, color: night.ink }}>
          {rows.map(([name, share], i) => (
            <div key={i} style={{ display: "flex", alignItems: "flex-end", marginBottom: 15, fontSize: 36, lineHeight: 1.2 }}>
              <span>{ellipsize(shown(name), 36, faces.bold, 300)}</span>
              {i === bill.w ? <span style={{ marginLeft: 12, marginBottom: 3, fontSize: 25, color: "#b4aec8" }}>paid</span> : null}
              {dots}
              <span>{figure(share)}</span>
            </div>
          ))}
          {more ? <div style={{ display: "flex", marginBottom: 15, fontSize: 30, color: "#b4aec8" }}>and {more} more</div> : null}
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "flex-end", marginTop: 14, ...poster, fontSize: 72, lineHeight: 1 }}>
            <span style={{ marginBottom: 8, fontSize: 34, color: "#ffb547" }}>GHS</span>
            <span style={{ marginLeft: 12, letterSpacing: -2, color: "#ffb547" }}>{figure(bill.c)}</span>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: faces.list }
  );
}
