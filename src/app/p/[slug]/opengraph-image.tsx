import { ImageResponse } from "next/og";
import { OG_WORDMARK, OG_WORDMARK_INK } from "@/lib/brandImages";
import { guestPlan, type GuestPlan } from "@/lib/sharedPlan";
import { PICTURE, pictureFaces, SKY_PAINT } from "@/lib/sharePicture";
import { clock } from "@/lib/sky";
import { createFreshServiceClient } from "@/lib/supabase/server";
import { fitText } from "@/lib/textFit";
import type { SavedPlan } from "@/lib/types";

export const alt = "An invitation made with Duro!";
export const size = PICTURE;
export const contentType = "image/png";
// Drawn fresh each time: switching Surprise mode on must change the preview at once.
export const dynamic = "force-dynamic";

/**
 * The picture that shows when a plan is pasted into WhatsApp.
 *
 * A shared plan is sent to one person, usually in a chat, and the preview is
 * the first thing they see and, if they do not tap, the only thing. So it is
 * the invitation they will find on the page: what it is and when, on the sky
 * it starts under, then the hours, each in its own.
 *
 * Drawn rather than photographed: a venue photo would show one stop out of
 * three, whichever happened to have a picture on file. Every word comes from
 * the guest's copy of the plan (lib/sharedPlan.ts), so there is no price, and
 * a surprise names its first stop and no other.
 */
export default async function Image({ params }: { params: { slug: string } }) {
  const [{ data, error }, faces] = await Promise.all([createFreshServiceClient().from("plans").select("*").eq("share_slug", params.slug).maybeSingle(), pictureFaces()]);
  if (error) throw error;
  const plan = data as (SavedPlan & { surprise?: boolean }) | null;
  const g: GuestPlan | null = plan ? guestPlan(plan, { surprise: Boolean(plan.surprise), now: -Infinity }) : null;

  // A dead link still needs a picture; an empty one shows as a broken card.
  if (!g || !g.stops.length) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: SKY_PAINT.night.to }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
          <img src={OG_WORDMARK} width={420} height={153} />
        </div>
      ),
      { ...size, fonts: faces.list }
    );
  }

  const first = SKY_PAINT[g.sky];
  const light = first.ink !== "#1b0c12";
  // As large as it goes on one line, or on two.
  const one = fitText(g.card.title, { face: faces.poster, width: 900, max: 168, min: 126 });
  const title = one.cut ? fitText(g.card.title, { face: faces.poster, width: 900, max: 132, min: 70, lines: 2, balance: true }) : one;
  const when = fitText(`${g.date}, ${g.from}`, { face: faces.poster, width: 1080, max: 58, min: 40 });
  // Four columns at most: a day with more says how many more.
  const shown = g.stops.length > 4 ? g.stops.slice(0, 3) : g.stops;
  const more = g.stops.length - shown.length;
  const columns = shown.length + (more ? 1 : 0);
  const wide = size.width / columns;
  const left = (i: number) => (i === 0 ? 60 : columns > 3 ? 28 : 36);

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", fontFamily: faces.textFamily, fontWeight: 700 }}>
        <div
          style={{
            display: "flex",
            flex: 1,
            flexDirection: "column",
            justifyContent: "space-between",
            padding: "50px 60px 36px",
            backgroundImage: `linear-gradient(180deg, ${first.from}, ${first.to})`,
            color: first.ink,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div style={{ display: "flex", flexDirection: "column" }}>
              {title.lines.map((line) => (
                <div key={line} style={{ display: "flex", fontFamily: faces.posterFamily, fontWeight: 800, fontSize: title.size, lineHeight: 0.96, letterSpacing: -0.03 * title.size, whiteSpace: "nowrap" }}>
                  {line}
                </div>
              ))}
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
            <img src={light ? OG_WORDMARK : OG_WORDMARK_INK} width={150} height={55} style={{ marginTop: 14 }} />
          </div>
          <div style={{ display: "flex", fontFamily: faces.posterFamily, fontWeight: 800, fontSize: when.size, letterSpacing: -0.03 * when.size, whiteSpace: "nowrap" }}>{when.lines[0]}</div>
        </div>

        <div style={{ display: "flex", height: 216 }}>
          {shown.map((st, i) => {
            const paint = SKY_PAINT[st.sky];
            const { at, half } = clock(st.time);
            const name = fitText(st.name, { face: faces.bold, width: wide - left(i) - 16, max: 32, min: 24, lines: 3 });
            return (
              <div
                key={st.key}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  width: wide,
                  padding: `28px 16px 0 ${left(i)}px`,
                  // The first hour goes on from the sky above it; the others start their own.
                  ...(i ? { backgroundImage: `linear-gradient(180deg, ${paint.from}, ${paint.to})` } : { backgroundColor: first.to }),
                  color: paint.ink,
                }}
              >
                <div style={{ display: "flex", alignItems: "flex-end", fontFamily: faces.posterFamily, fontWeight: 800 }}>
                  <span style={{ fontSize: 60, lineHeight: 1, letterSpacing: -1.8 }}>{at}</span>
                  <span style={{ marginLeft: 8, marginBottom: 5, fontSize: 28, lineHeight: 1 }}>{half}</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", marginTop: 12, fontSize: name.size, lineHeight: 1.16 }}>
                  {name.lines.map((line) => (
                    <div key={line} style={{ display: "flex", whiteSpace: "nowrap" }}>
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {more ? (
            <div style={{ display: "flex", alignItems: "center", width: wide, paddingLeft: left(3), backgroundColor: SKY_PAINT.night.to, color: SKY_PAINT.night.ink, fontSize: 34 }}>and {more} more</div>
          ) : null}
        </div>
      </div>
    ),
    { ...size, fonts: faces.list }
  );
}
