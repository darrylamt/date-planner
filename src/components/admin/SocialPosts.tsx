"use client";

import { useState } from "react";
import { flyerParam } from "@/lib/flyerLink";
import { ASPECT, type Look } from "@/lib/flyerLook";
import { SCHEDULE_ROWS, inDateOrder, lineupCaption, lineupSections, rangeLabel, type LineupItem } from "@/lib/lineupText";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { CopyBox } from "./CopyBox";
import { FlyerImage } from "./FlyerImage";
import { LookBar, useLook } from "./FlyerLook";
import { Seg } from "./Pills";
import { dayLabel } from "./dates";
import { Bar, Empty } from "./ui";

export type SocialView = "weekend" | "next4" | "month" | "blog";

/** What the server read for the view that is open, and nothing for the others. */
export type SocialData =
  | { view: "weekend"; from: string; cards: { title: string; spec: Record<string, unknown> }[]; whatsapp: string; instagram: string }
  | { view: "next4" | "month"; title: string; from: string; to: string; best: LineupItem[] }
  | { view: "blog"; posts: { slug: string; title: string; day: string }[] };

/** What a list has room for, by size. A schedule's ribbons take more (SCHEDULE_ROWS). */
const LIST_ROWS = { post: 13, story: 18, square: 9 };

/**
 * What the social media person posts, ready made (owner, 15 Nov 2026): the
 * weekend post, what is on over the coming weeks, and the blog. One at a
 * time, because every picture on the page is drawn when it opens. A colour
 * or a size only redraws them: the words are already here.
 */
export function SocialPosts({ data, month }: { data: SocialData; month: string }) {
  const [look, setLook] = useLook();
  const views: { id: SocialView; label: string }[] = [
    { id: "weekend", label: "This weekend" },
    { id: "next4", label: "Next 4 weeks" },
    { id: "month", label: month },
    { id: "blog", label: "Blog" },
  ];
  const to = (id: SocialView) => {
    const q = new URLSearchParams({ ...(id === "weekend" ? {} : { show: id }), ...(look.theme === "rose" ? {} : { theme: look.theme }), ...(look.format === "post" ? {} : { format: look.format }) });
    return `/admin/social${q.size ? `?${q}` : ""}`;
  };
  return (
    <>
      <Bar end={data.view === "blog" ? undefined : <LookBar look={look} onChange={setLook} />}>
        <nav className="adm-pills" aria-label="What to post">
          {views.map((v) => (
            <AdminLink key={v.id} href={to(v.id)} scroll={false} className="adm-pill" aria-current={v.id === data.view ? "page" : undefined}>
              {v.label}
            </AdminLink>
          ))}
        </nav>
      </Bar>
      {data.view === "weekend" ? <Weekend d={data} look={look} /> : data.view === "blog" ? <Blog d={data} /> : <Lineup key={data.view} d={data} look={look} />}
    </>
  );
}

const picture = (spec: Record<string, unknown>) => `/api/flyer?d=${flyerParam(spec)}`;
function Edit({ spec }: { spec: Record<string, unknown> }) {
  return (
    <AdminLink href={`/admin/social/flyers?d=${flyerParam(spec)}`} className="btn2 btnsm">
      Edit
    </AdminLink>
  );
}

function Weekend({ d, look }: { d: Extract<SocialData, { view: "weekend" }>; look: Look }) {
  if (d.cards.length < 2) return <Empty icon="calendar">Nothing is listed for this weekend yet.</Empty>;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 xl:grid-cols-6">
        {d.cards.map((c, i) => {
          const spec = { ...c.spec, ...look };
          return (
            <FlyerImage key={i} src={picture(spec)} name={`duro-weekend-${d.from}-${i}.png`} alt={c.title} aspect={ASPECT[look.format]} label={i ? `${i}. ${c.title}` : c.title}>
              <Edit spec={spec} />
            </FlyerImage>
          );
        })}
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CopyBox title="For Instagram" text={d.instagram} />
        <CopyBox title="For the WhatsApp Channel" text={d.whatsapp} />
      </div>
    </>
  );
}

function Lineup({ d, look }: { d: Extract<SocialData, { view: "next4" | "month" }>; look: Look }) {
  const [shape, setShape] = useState("schedule");
  if (!d.best.length) return <Empty icon="calendar">Nothing but weekly nights is listed for these dates yet.</Empty>;
  const holds = { schedule: SCHEDULE_ROWS[look.format], list: LIST_ROWS[look.format] };
  const items = inDateOrder(d.best.slice(0, shape === "list" ? holds.list : holds.schedule));
  const spec = { ...look, layout: shape, eyebrow: rangeLabel(d.from, d.to), title: d.title, title2: "in Accra.", sections: lineupSections(items), cta: "Plan it on the Duro! app" };
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-[320px_minmax(0,1fr)]">
      <div>
        <FlyerImage src={picture(spec)} name={`duro-${d.view}-${d.from}.png`} alt={`${d.title} in Accra`} aspect={ASPECT[look.format]}>
          <Edit spec={spec} />
        </FlyerImage>
      </div>
      <div>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          {/* A schedule has ribbons and a date block each; a list fits more. */}
          {d.best.length > holds.schedule ? (
            <Seg
              label="How it is laid out"
              options={[
                { id: "schedule", label: "Schedule" },
                { id: "list", label: "Longer list" },
              ]}
              current={shape}
              onPick={setShape}
            />
          ) : null}
          <span className="text-[13.5px] text-mutedbrown">{items.length < d.best.length ? `The best ${items.length} of ${d.best.length} events` : `${items.length} ${items.length === 1 ? "event" : "events"}`}</span>
        </div>
        <CopyBox title="Caption" text={lineupCaption(`${d.title} in Accra,`, d.from, d.to, items)} />
      </div>
    </div>
  );
}

function Blog({ d }: { d: Extract<SocialData, { view: "blog" }> }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!d.posts.length) return <Empty icon="list">No posts yet. One is written every morning at 6.</Empty>;
  return (
    <div className="adm-list">
      {d.posts.map((p) => (
        <div key={p.slug} className="adm-row flex-wrap">
          <div className="min-w-0 flex-1 basis-[220px]">
            <div className="font-semibold">{p.title}</div>
            <div className="text-[12.5px] text-mutedbrown">{dayLabel(p.day)}</div>
          </div>
          <button
            type="button"
            className="btn2 btnsm"
            onClick={async () => {
              await navigator.clipboard.writeText(`${window.location.origin}/blog/${p.slug}`);
              setCopied(p.slug);
              setTimeout(() => setCopied(null), 1800);
            }}
          >
            {copied === p.slug ? "Copied" : "Copy link"}
          </button>
          <a href={`/blog/${p.slug}`} target="_blank" rel="noopener" className="adm-icon-btn" aria-label={`Open ${p.title}`}>
            <AdminIcon name="external" size={16} />
          </a>
        </div>
      ))}
    </div>
  );
}
