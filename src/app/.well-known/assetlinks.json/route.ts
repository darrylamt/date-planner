import { NextResponse } from "next/server";

/**
 * Android App Links (owner, 6 Dec 2026): shared venue, event and Trips links
 * open straight in the app on an Android phone that has it.
 *
 * Android checks the app's signing certificate against this file. The
 * fingerprints live in ANDROID_SHA256_FINGERPRINTS (comma-separated), from
 * Play Console -> Test and release -> App integrity -> App signing (the app
 * signing key and the upload key), so a key change is an environment change,
 * not a deploy. Until it is set the list is empty and links open the web page.
 */
export function GET() {
  const fingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(s));
  return NextResponse.json(
    fingerprints.length
      ? [
          {
            relation: ["delegate_permission/common.handle_all_urls"],
            target: { namespace: "android_app", package_name: "com.darrylamt.aduro", sha256_cert_fingerprints: fingerprints },
          },
        ]
      : [],
    { headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
