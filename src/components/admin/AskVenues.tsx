"use client";

import { fold } from "@/lib/fold";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { CopyBox } from "./CopyBox";
import { Field } from "./Field";
import { Pills } from "./Pills";
import { Records, postTo } from "./Records";

export type AskStatus = "todo" | "messaged" | "agreed" | "posting" | "declined";
export interface AskVenue {
  id: string;
  name: string;
  area: string | null;
  /** Without its @. */
  instagram: string;
  /** Its menu page's address. */
  menu: string;
  status: AskStatus;
  notes: string;
}

const STATUS: { id: AskStatus; label: string }[] = [
  { id: "todo", label: "To ask" },
  { id: "messaged", label: "Messaged" },
  { id: "agreed", label: "Agreed" },
  { id: "posting", label: "Posting" },
  { id: "declined", label: "Declined" },
];
const BADGE: Record<AskStatus, string> = { todo: "b-off", messaged: "b-stale", agreed: "b-ok", posting: "b-ok", declined: "b-off" };

/** The first message to a venue, from Duro!'s Instagram. Short, specific, and the offer up front. */
const message = (v: AskVenue) =>
  [
    `Hi ${v.name}! We're Duro!, the app people in Accra use to plan a night out. You're on it, and people keep you in their plans.`,
    "",
    `Your menu and prices have their own page: ${v.menu}`,
    "",
    "We'd love to feature you. If you put that link in your bio (as \"Menu and prices\") and repost a Duro! post that tags you once a month, we'll give you three months of Duro! Portal Pro free: see how many people plan around you, and update your menu and photos yourself.",
    "",
    "We've attached a post we made for you. Interested?",
  ].join("\n");

interface Draft {
  status: AskStatus;
  notes: string;
}

/** Venues to ask to share Duro! with their own followers (owner, 16 Nov 2026), and where each conversation is. */
export function AskVenues({ venues }: { venues: AskVenue[] }) {
  return (
    <Records<AskVenue, Draft>
      rows={venues}
      id={(v) => v.id}
      unit={["venue", "venues"]}
      placeholder="Venue, area or @name"
      match={(v, needle) => fold(`${v.name} ${v.area ?? ""} @${v.instagram}`).includes(needle)}
      // "every", not "all": the page opens on the first of these, who is still to ask.
      filters={[...STATUS.map((s) => ({ ...s, test: (v: AskVenue) => v.status === s.id })), { id: "every", label: "All", test: () => true }]}
      columns={[
        { label: "Venue", cell: (v) => v.name },
        { label: "Area", cell: (v) => v.area },
        { label: "Instagram", cell: (v) => `@${v.instagram}` },
        { label: "Notes", cell: (v) => (v.notes ? <span className="line-clamp-1">{v.notes}</span> : null) },
      ]}
      under={(v) => [v.area, `@${v.instagram}`].filter(Boolean).join(" · ")}
      tags={(v) => (v.status === "todo" ? null : <span className={`badge ${BADGE[v.status]}`}>{STATUS.find((s) => s.id === v.status)!.label}</span>)}
      dim={(v) => v.status === "declined"}
      empty="None here."
      title={(v) => v.name}
      note={(v) => [v.area, `@${v.instagram}`].filter(Boolean).join(" · ")}
      draft={(v) => ({ status: v?.status ?? "todo", notes: v?.notes ?? "" })}
      form={(d, set, v) =>
        v ? (
          <>
            <div className="grid grid-cols-1 gap-3 md:col-span-2">
              <CopyBox title="Message" text={message(v)} short />
              <div className="flex flex-wrap gap-2">
                {/* Opening the chat is nearly always sending it, so the line under this says so already. */}
                <a href={`https://ig.me/m/${v.instagram}`} target="_blank" rel="noopener" className="btn btnsm" onClick={() => d.status === "todo" && set({ status: "messaged" })}>
                  Open their chat <AdminIcon name="external" size={14} />
                </a>
                <AdminLink href={`/admin/social/flyers?venue=${v.id}`} className="btn2 btnsm">
                  Make their flyer
                </AdminLink>
                <a href={v.menu} target="_blank" rel="noopener" className="btn2 btnsm">
                  Their menu page
                </a>
              </div>
            </div>
            <Field label="Where it stands" wide>
              <Pills label="Where it stands" options={STATUS} current={d.status} onPick={(id) => set({ status: id as AskStatus })} />
            </Field>
            <Field label="Notes" wide>
              <textarea className="inp min-h-[84px]" maxLength={500} placeholder="Who replied, what they said, when to follow up" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </>
        ) : null
      }
      save={(d, v) => postTo("/api/admin/social/outreach", { venueId: v!.id, status: d.status, notes: d.notes })}
    />
  );
}
