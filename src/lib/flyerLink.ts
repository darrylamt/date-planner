/** A flyer spec as ?d= for /api/flyer: JSON in base64url, the same in the browser and on the server. */
export function flyerParam(spec: unknown): string {
  const json = JSON.stringify(spec);
  const b64 = typeof window === "undefined" ? Buffer.from(json, "utf8").toString("base64") : btoa(unescape(encodeURIComponent(json)));
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** And back again: what a ?d= holds, or null when it can't be read. */
export function flyerFrom(d: string): Record<string, unknown> | null {
  try {
    const bytes = Uint8Array.from(atob(d.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
    const spec: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return spec && typeof spec === "object" && !Array.isArray(spec) ? (spec as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
