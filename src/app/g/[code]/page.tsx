import type { Metadata } from "next";
import { GetOrOpen } from "@/components/shared/AppOnly";
import { Site } from "@/components/site/Site";
import { longDate } from "@/lib/format";
import { appBanner } from "@/lib/links";
import { ROOM_CODE } from "@/lib/rooms";
import { SHARE_IMAGE } from "@/lib/site";
import { createFreshServiceClient } from "@/lib/supabase/server";

/**
 * An invitation to a group (0123), opened by somebody without the app, or on
 * a computer. The group's name and how many are in it, never who: the link
 * travels through other people's chats.
 */
export const dynamic = "force-dynamic";

async function groupOf(code: string) {
  if (!ROOM_CODE.test(code)) return null;
  const { data, error } = await createFreshServiceClient().from("rooms").select("name, event_date, archived_at, room_members(count)").eq("code", code).eq("kind", "group").maybeSingle();
  // An unanswered read must not tell somebody their invitation has run out.
  if (error) throw error;
  const g = data as unknown as { name: string; event_date: string | null; archived_at: string | null; room_members: { count: number }[] } | null;
  return g && !g.archived_at ? { name: g.name, day: g.event_date, people: g.room_members[0]?.count ?? 0 } : null;
}

export async function generateMetadata({ params }: { params: { code: string } }): Promise<Metadata> {
  const base: Metadata = { robots: { index: false, follow: false } };
  const g = await groupOf(params.code);
  if (!g) return { ...base, title: "A group on Duro!" };
  const title = `Join ${g.name} on Duro!`;
  const description = "Chat, vote and plan the outing together. Joining is free.";
  return { ...base, title, description, openGraph: { title, description, siteName: "Duro!", images: [SHARE_IMAGE] }, itunes: appBanner(`/g/${params.code}`) };
}

export default async function GroupInvitePage({ params }: { params: { code: string } }) {
  const g = await groupOf(params.code);
  if (!g) {
    return (
      <Site frame="quiet" campaign="group_invite">
        <div className="s-wrap s-lost">
          <h1 className="s-h1">This invitation has changed</h1>
          <p className="s-lede">The group has a new link, or has finished. Ask whoever sent you this for another.</p>
        </div>
      </Site>
    );
  }
  return (
    <Site frame="quiet" action={null}>
      <div className="s-wrap">
        <section className="s-invite s-sky s-sky-evening">
          <div className="s-invite-say">
            <div>
              <h1 className={`s-h1 ${g.name.split(/\s+/).some((w) => w.length > 10) || g.name.length > 26 ? "s-invite-long" : ""}`}>
                Join
                <br />
                {g.name}
              </h1>
              <p className="s-chips">
                {g.day ? <span>{longDate(g.day).replace(",", "")}</span> : null}
                <span>
                  {g.people} {g.people === 1 ? "person" : "people"} in it
                </span>
              </p>
            </div>
            <p className="s-lede">Chat, vote on where to go, and plan the outing together, with Duro! there to ask.</p>
          </div>
          <div className="s-rsvp">
            <h2 className="s-poster s-rsvp-h">You’re invited</h2>
            <p>Get the app, then open this link again. Joining is free.</p>
            <GetOrOpen appPath={`g/${params.code}`} path={`/g/${params.code}`} campaign="group_invite" open="I have Duro!" note="On iPhone only for now." />
          </div>
        </section>
      </div>
    </Site>
  );
}
