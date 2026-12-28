import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { SharedPlan } from "@/components/shared/SharedPlan";
import { isPro } from "@/lib/entitlements";
import { guestPlan, whereInWords } from "@/lib/sharedPlan";
import { createFreshServiceClient } from "@/lib/supabase/server";
import type { SavedPlan } from "@/lib/types";

export const dynamic = "force-dynamic";

type Row = SavedPlan & { surprise?: boolean };

/**
 * Served by its slug through the service role: plans have no public SELECT
 * policy. A slug nobody has is null; a database that did not answer throws,
 * so somebody's invitation is never called a page that does not exist.
 */
const planOf = cache(async (slug: string): Promise<Row | null> => {
  const { data, error } = await createFreshServiceClient().from("plans").select("*").eq("share_slug", slug).maybeSingle();
  if (error) throw error;
  return data as Row | null;
});

/**
 * A Pro feature, checked here too: the column is the owner's to write, Pro or
 * not. A check that fails to answer leaves the surprise a surprise.
 */
async function isSurprise(plan: Row): Promise<boolean> {
  if (!plan.surprise || !plan.user_id) return false;
  const { data, error } = await createFreshServiceClient().from("entitlements").select("tier,status,expires_at").eq("user_id", plan.user_id).maybeSingle();
  return error ? true : isPro(data ?? { tier: "free", status: "none", expires_at: null });
}

/**
 * What the link looks like before anyone opens it.
 *
 * A shared plan is almost always pasted into a chat, so the preview is the
 * first thing the person sees and, if they do not tap, the only thing. The
 * occasion's own words, the day, and where it goes; never what it costs. Not
 * indexed: these links are unlisted and sent to one person, and a search result
 * naming someone's anniversary is not a feature.
 */
export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const plan = await planOf(params.slug);
  if (!plan) return { title: "Duro!", robots: { index: false, follow: false } };

  // Surprise mode: the preview names the first stop only, whoever asks and whenever.
  const g = guestPlan(plan, { surprise: Boolean(plan.surprise), now: -Infinity });
  const title = `${g.card.title}, ${g.date}`;
  const description = `From ${g.from}: ${whereInWords(plan, Boolean(plan.surprise))}.`;
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { title, description, type: "website", siteName: "Duro!" },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Shared plan, public and read-only. What a guest may see of it is decided in lib/sharedPlan.ts. */
export default async function SharedPlanPage({ params }: { params: { slug: string } }) {
  const plan = await planOf(params.slug);
  if (!plan) notFound();
  const surprise = await isSurprise(plan);
  const now = Date.now();
  return <SharedPlan plan={guestPlan(plan, { surprise, now })} slug={params.slug} now={now} />;
}
