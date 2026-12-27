/** A flyer's colour and its shape, for the browser: flyer.tsx draws them, and only the server can read that. */
export type Format = "post" | "story" | "square";
export interface Look {
  theme: string;
  format: Format;
}

export const LOOK_THEMES = [
  { id: "rose", label: "Duro rose", swatch: "#E11D48" },
  { id: "sunset", label: "Sunset", swatch: "#FF6A2B" },
  { id: "night", label: "Night", swatch: "#170C2C" },
  { id: "gold", label: "Gold", swatch: "#F2C14E" },
  { id: "green", label: "Green", swatch: "#1F7A4D" },
];
export const LOOK_FORMATS: { id: Format; label: string }[] = [
  { id: "post", label: "Post" },
  { id: "story", label: "Story" },
  { id: "square", label: "Square" },
];
export const ASPECT: Record<Format, string> = { post: "aspect-[4/5]", story: "aspect-[9/16]", square: "aspect-square" };
export const isFormat = (f: unknown): f is Format => f === "post" || f === "story" || f === "square";
