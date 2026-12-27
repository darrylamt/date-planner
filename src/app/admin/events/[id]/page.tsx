import { notFound } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { AdminLink } from "@/components/admin/AdminLink";
import { EventForm } from "@/components/admin/EventForm";
import { GaderinEvent } from "@/components/admin/GaderinEvent";
import { draftOf } from "@/components/admin/eventDraft";
import { TICKET_SITES, dayLabel, ticketLabel } from "@/components/admin/eventWords";
import type { EventRow } from "@/lib/types";

export const dynamic = "force-dynamic";

type Full = EventRow & {
  is_active: boolean;
  external_key: string | null;
  organiser_name?: string | null;
  venues: { id: string; name: string; area_id: string; areas: { name: string } | null } | null;
  areas: { name: string } | null;
};

/** One event, and its other dates still to come. */
export default async function EventPage({ params }: { params: { id: string } }) {
  const db = await adminDataClient(["events"]);
  const [{ data }, { data: areas }] = await Promise.all([
    db.from("events").select("*, venues(id, name, area_id, areas(name)), areas(name)").eq("id", params.id).maybeSingle(),
    db.from("areas").select("id, name").order("name"),
  ]);
  if (!data) notFound();
  const e = data as unknown as Full;
  const today = new Date().toISOString().slice(0, 10);
  const [source, ...slug] = (e.external_key ?? "").split(":");
  // "gaderin:<slug>:<date>"
  const gaderin = source === "gaderin" ? slug.slice(0, -1).join(":") : null;

  const same = db.from("events").select("id, title, event_date").neq("id", e.id).gte("event_date", today).eq("is_active", e.is_active).order("event_date").limit(400);
  const { data: rest } = await (e.venue_id ? same.eq("venue_id", e.venue_id) : same.is("venue_id", null).eq("title", e.title));
  const others = ((rest ?? []) as { id: string; title: string; event_date: string }[])
    .filter((x) => x.title.trim().toLowerCase() === e.title.trim().toLowerCase())
    .map((x) => ({ id: x.id, date: x.event_date }));

  const place = e.venues ? { id: e.venues.id, name: e.venues.name, area: e.venues.areas?.name ?? null, area_id: e.venues.area_id } : null;
  const draft = draftOf(e, place);
  const said = [
    [dayLabel(e.event_date), e.start_time?.slice(0, 5)].filter(Boolean).join(", "),
    [place?.name, place?.area ?? e.areas?.name].filter(Boolean).join(", "),
    ticketLabel(e.cost_ghs),
    e.organiser_name ? `By ${e.organiser_name}` : null,
  ].filter(Boolean);

  return (
    <>
      <div className="adm-venue-head">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h1>{e.title}</h1>
          {e.is_active ? null : <span className="badge b-off">Switched off</span>}
          {e.event_date < today ? <span className="badge b-off">Past</span> : null}
        </div>
        <p className="mt-1 text-[14px] text-mutedbrown">{said.join(" · ")}</p>
        {others.length ? (
          <nav className="adm-pills mt-3" aria-label="Its other dates">
            {others.slice(0, 8).map((o) => (
              <AdminLink key={o.id} href={`/admin/events/${o.id}`} className="adm-pill adm-pill-sm">
                {dayLabel(o.date)}
              </AdminLink>
            ))}
            {others.length > 8 ? <span className="self-center text-[13px] text-mutedbrown">and {others.length - 8} more</span> : null}
          </nav>
        ) : null}
      </div>
      {gaderin ? (
        <GaderinEvent key={e.id} slug={gaderin} ids={[e.id, ...others.map((o) => o.id)]} url={e.source_url} draft={draft} />
      ) : (
        <EventForm key={e.id} event={{ id: e.id, draft }} areas={(areas ?? []) as { id: string; name: string }[]} others={others} note={TICKET_SITES[source] ? `When its page on ${TICKET_SITES[source]} changes, its date, time and price change here too.` : undefined} />
      )}
    </>
  );
}
