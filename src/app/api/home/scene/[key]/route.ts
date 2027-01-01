import { NextResponse } from "next/server";
import sharp from "sharp";
import { CUT, sceneAt } from "@/lib/homeScenes";

/*
 * A photo for the top of the app's Home, cut tall for a phone (1 Jan 2027).
 *
 * The originals are mostly wide, and up to several MB, so a phone would have
 * loaded a whole room to show a third of it. Cut here they are 30 to 170 KB.
 * Made once: the address changes when the cut does, so the edge and the phone
 * keep what they have been given.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(_request: Request, { params }: { params: { key: string } }) {
  const scene = sceneAt(params.key);
  if (!scene) return NextResponse.json({ error: "No such picture." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  try {
    const res = await fetch(scene.url, { cache: "no-store", signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error(`the original answered ${res.status}`);
    // Turned upright first: a phone's photo may say which way up it is rather than be it.
    const { data, info } = await sharp(Buffer.from(await res.arrayBuffer())).rotate().toBuffer({ resolveWithObject: true });
    const width = Math.round(Math.min(info.width, info.height * CUT.shape));
    const height = Math.round(Math.min(info.height, width / CUT.shape));
    const cut = await sharp(data)
      .extract({ left: Math.round(((info.width - width) * scene.x) / 100), top: Math.round(((info.height - height) * scene.y) / 100), width, height })
      .resize({ width: CUT.width, withoutEnlargement: true })
      .webp({ quality: CUT.quality })
      .toBuffer();
    return new NextResponse(new Uint8Array(cut), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" },
    });
  } catch (e) {
    console.error("a photo for the app's Home could not be cut", scene.name, e);
    return NextResponse.json({ error: "Could not read that picture." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
