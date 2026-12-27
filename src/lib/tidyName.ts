/**
 * A name as it reads in a message: no "untitled 04:" a listing came with, no
 * "(main branch)", and a name typed in capitals in ordinary case. In a file
 * of its own so the browser can use it without the rest of the nudges.
 */
export function tidyName(raw: string): string {
  let t = raw.replace(/^untitled\s*\d*\s*[:\-–]\s*/i, "").replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
  if (t.length > 3 && t === t.toUpperCase() && /[A-Z]/.test(t)) {
    t = t.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
  }
  return t.slice(0, 70);
}
