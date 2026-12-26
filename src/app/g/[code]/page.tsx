import type { Metadata } from "next";
import { AppOnly } from "@/components/shared/AppOnly";
import { longDate } from "@/lib/format";
import { appBanner } from "@/lib/links";
import { ROOM_CODE } from "@/lib/rooms";
import { createFreshServiceClient } from "@/lib/supabase/server";

/**
 * An invitation to a group (0123), opened by somebody without the app, or on
 * a computer. The group's name and how many are in it, never who: the link
 * travels through other people's chats.
 */
export const dynamic = "force-dynamic";

async function groupOf(code: string) {
  if (!ROOM_CODE.test(code)) return null;
  const { data } = await createFreshServiceClient().from("rooms").select("name, event_date, archived_at, room_members(count)").eq("code", code).eq("kind", "group").maybeSingle();
  const g = data as unknown as { name: string; event_date: string | null; archived_at: string | null; room_members: { count: number }[] } | null;
  return g && !g.archived_at ? { name: g.name, day: g.event_date, people: g.room_members[0]?.count ?? 0 } : null;
}

export async function generateMetadata({ params }: { params: { code: string } }): Promise<Metadata> {
  const base: Metadata = { robots: { index: false, follow: false } };
  const g = await groupOf(params.code);
  if (!g) return { ...base, title: "A group on Duro!" };
  const title = `Join ${g.name} on Duro!`;
  const description = "Chat, vote and plan the outing together. Joining is free.";
  return { ...base, title, description, openGraph: { title, description }, itunes: appBanner(`/g/${params.code}`) };
}

export default async function GroupInvitePage({ params }: { params: { code: string } }) {
  const g = await groupOf(params.code);
  if (!g) {
    return (
      <AppOnly
        eyebrow="A group on Duro!"
        name="This link has changed"
        where={null}
        image={null}
        appPath=""
        note="The group has a new link, or has finished. Ask whoever sent you this for another."
        campaign="group_invite"
      />
    );
  }
  return (
    <AppOnly
      eyebrow="You're invited"
      name={g.name}
      where={[`${g.people} ${g.people === 1 ? "person" : "people"} in it`, g.day ? longDate(g.day) : null].filter(Boolean).join(" · ")}
      image={null}
      appPath={`g/${params.code}`}
      note="Chat, vote on where to go, and plan the outing together, with Duro there to ask. Joining is free. Get the app, then open this link again."
      campaign="group_invite"
    />
  );
}
