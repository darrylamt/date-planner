import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppOnly } from "@/components/shared/AppOnly";
import { longDate, time12 } from "@/lib/format";
import { appBanner } from "@/lib/links";
import { SHARE_IMAGE } from "@/lib/site";
import { createServiceClient } from "@/lib/supabase/server";

/*
 * An event shared from the app (aduro://event/<id>), as /v is for a venue
 * (owner, 26 Nov 2026: a shared event sent the ticket link, not Duro!). Its
 * name, when and where, and its poster; the event itself opens in the app.
 */
export const revalidate = 3600;

async function eventOf(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await createServiceClient()
    .from("events")
    .select("title, event_date, start_time, image_url, is_active, venues(name, image_url, areas(name))")
    .eq("id", id)
    .maybeSingle();
  // Said out loud: an unanswered read must not become "no such event" for the hour this page is kept.
  if (error) throw error;
  const e = data as {
    title: string;
    event_date: string;
    start_time: string | null;
    image_url: string | null;
    is_active: boolean;
    venues: { name: string; image_url: string | null; areas: { name: string } | null } | null;
  } | null;
  if (!e || !e.is_active) return null;
  // A night runs past midnight: over at six the next morning.
  const over = Date.now() > Date.parse(`${e.event_date}T06:00:00Z`) + 86_400_000;
  const day = longDate(e.event_date).replace(",", "");
  return {
    name: e.title,
    over,
    when: over ? `This was on ${day}` : [day, e.start_time ? time12(e.start_time) : null].filter(Boolean).join(", "),
    place: e.venues ? [e.venues.name, e.venues.areas?.name].filter(Boolean).join(", ") : null,
    image: e.image_url ?? e.venues?.image_url ?? null,
    poster: Boolean(e.image_url),
  };
}

export async function generateMetadata({ params }: { params: { id: string } }): Promise<Metadata> {
  const e = await eventOf(params.id);
  const base: Metadata = { robots: { index: false, follow: false } };
  if (!e) return { ...base, title: "An event on Duro!" };
  const description = `${[e.when, e.place].filter(Boolean).join(", at ")}. See it in Duro!`;
  return { ...base, title: e.name, description, openGraph: { title: e.name, description, siteName: "Duro!", images: [e.image ?? SHARE_IMAGE] }, itunes: appBanner(`/e/${params.id}`) };
}

export default async function SharedEventPage({ params }: { params: { id: string } }) {
  const e = await eventOf(params.id);
  if (!e) notFound();
  return (
    <AppOnly
      name={e.name}
      facts={[e.when, e.place]}
      image={e.image}
      poster={e.poster}
      appPath={`event/${params.id}`}
      path={`/e/${params.id}`}
      say={e.over ? "It has been and gone. What’s on next is in the app." : "Tickets, the way there and a night planned around it are in the app."}
    />
  );
}
