"""Copy the app's day-trip guides (mobile/src/lib/guides.ts) to the website (src/lib/guides.ts).

The web copy differs only in the icon type, which is an SF Symbol name in the app.
Run from the repo root: python scripts/copy-guides.py
"""
src = open("mobile/src/lib/guides.ts", encoding="utf-8").read()
imp = 'import type { SymbolViewProps } from "expo-symbols";\n'
assert src.startswith(imp), "the app's guides.ts no longer starts with the expo-symbols import"
src = src[len(imp):].replace('type Icon = SymbolViewProps["name"];', "type Icon = string;")
head = """/*
 * COPY of mobile/src/lib/guides.ts for the website's public guide pages
 * (owner, 10 Dec 2026: make the Togo trip a public page). The only change
 * is the icon type: SF Symbol names are plain strings here. Edit the app's
 * copy, then re-copy (see scripts/copy-guides.py).
 */
"""
open("src/lib/guides.ts", "w", encoding="utf-8").write(head + src)
print("copied")
