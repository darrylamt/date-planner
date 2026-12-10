import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppOnly } from "@/components/shared/AppOnly";
import { appBanner } from "@/lib/links";

/*
 * A day-trip guide shared from the app (aduro://trip/guide/<slug>). The guide
 * itself lives in the app (mobile/src/lib/guides.ts); like every shared page
 * (owner, 3 Nov 2026: "users can only view if they have the app") this shows
 * the title and the photo, and the day is in the app.
 */
const GUIDES: Record<string, { title: string; where: string; image: string; credit: string; description: string }> = {
  lome: {
    title: "Lomé in a day",
    where: "Accra to Togo and back, from about GHS 575",
    image: "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ac/Lome_Beach_Togo_1.jpg/1280px-Lome_Beach_Togo_1.jpg",
    credit: "Photo: Philip Nalangan, CC BY 4.0, via Wikimedia Commons",
    description: "A day trip from Accra to Lomé: the border, the prices, the maps and the French you'll need.",
  },
};

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const g = GUIDES[params.slug];
  const base: Metadata = { robots: { index: false, follow: false } };
  if (!g) return { ...base, title: "A day trip on Duro!" };
  return { ...base, title: g.title, description: g.description, openGraph: { title: g.title, description: g.description, images: [g.image] }, itunes: appBanner(`/guide/${params.slug}`) };
}

export default function SharedGuidePage({ params }: { params: { slug: string } }) {
  const g = GUIDES[params.slug];
  if (!g) notFound();
  return (
    <AppOnly
      eyebrow="A day trip on Duro!"
      name={g.title}
      where={g.where}
      image={g.image}
      credit={g.credit}
      appPath={`trip/guide/${params.slug}`}
      note="Somebody sent you this from Duro!. The whole day is in the app: the border, every price, the maps, and the French to get you through it."
      campaign="shared_guide"
    />
  );
}
