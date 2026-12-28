import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppOnly } from "@/components/shared/AppOnly";
import { cinemaShort, type FilmRow } from "@/lib/films";
import { appBanner } from "@/lib/links";
import { SHARE_IMAGE } from "@/lib/site";
import { createServiceClient } from "@/lib/supabase/server";

/*
 * A film shared from the app (26 Dec 2026), as /e is for an event: its
 * poster, its name and which cinemas. Never "until": Silverbird lists a week
 * at a time, so the last day we hold is not the last day it shows. Showtimes, what it is
 * about and a night planned around it are in the app. The same address
 * opens the film there on a phone that has Duro!.
 */
export const revalidate = 1800;

async function filmOf(slug: string) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  const { data, error } = await createServiceClient()
    .from("cinema_showtimes")
    .select("title, cinema_name, poster_url, show_date, is_active")
    .eq("film_slug", slug)
    .order("show_date", { ascending: false })
    .order("id")
    .limit(300);
  // Said out loud: an unanswered read must not become "no such film" while this page is kept.
  if (error) throw error;
  const rows = (data ?? []) as (Pick<FilmRow, "title" | "cinema_name" | "poster_url" | "show_date"> & { is_active: boolean })[];
  if (!rows.length) return null;
  const today = new Date().toISOString().slice(0, 10);
  const ahead = rows.filter((r) => r.is_active && r.show_date >= today);
  const cinemas = [...new Set(ahead.map((r) => cinemaShort(r.cinema_name)))].sort();
  return {
    name: rows[0].title,
    where: ahead.length ? `Now showing at Silverbird, ${cinemas.join(" and ")}` : "No showings listed right now",
    image: rows.find((r) => r.poster_url)?.poster_url ?? null,
  };
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const f = await filmOf(params.slug);
  const base: Metadata = { robots: { index: false, follow: false } };
  if (!f) return { ...base, title: "A film on Duro!" };
  const description = `${f.where}. See it in Duro!`;
  return { ...base, title: f.name, description, openGraph: { title: f.name, description, siteName: "Duro!", images: [f.image ?? SHARE_IMAGE] }, itunes: appBanner(`/film/${params.slug}`) };
}

export default async function SharedFilmPage({ params }: { params: { slug: string } }) {
  const f = await filmOf(params.slug);
  if (!f) notFound();
  return (
    <AppOnly
      name={f.name}
      facts={[f.where]}
      image={f.image}
      poster
      appPath={`film/${params.slug}`}
      path={`/film/${params.slug}`}
      say="Showtimes, what it’s about and a night planned around it are in the app."
      campaign="shared_film"
    />
  );
}
