import { Fragment } from "react";
import { notFound } from "next/navigation";
import { dayLabel } from "@/components/admin/dates";
import { adminDataClient } from "@/lib/adminAuth";
import { durobotConversation } from "@/lib/durobotStats";

export const dynamic = "force-dynamic";

/** Durobot writes a name as **this**, and the app shows it in bold. */
const said = (text: string) => text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <b key={i} className="font-semibold">{part}</b> : part));
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Accra", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** One Durobot chat, read through: what they said on the right, as on their phone, and what Durobot did and answered. */
export default async function AdminDurobotConversation({ params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const db = await adminDataClient();
  const c = await durobotConversation(db, params.id);
  if (!c) notFound();
  return (
    <div className="max-w-[720px]">
      <h1 className="mb-1">{c.title || "A chat"}</h1>
      <p className="mb-5 text-[14px] text-mutedbrown">{c.who}</p>
      <div className="grid grid-cols-1 gap-3">
        {c.turns.map((t, i) => (
          <Fragment key={i}>
            {/* A chat can be left and picked up weeks later. Accra keeps to UTC, so its days are these. */}
            {t.at.slice(0, 10) !== c.turns[i - 1]?.at.slice(0, 10) ? <div className="mt-1 text-center text-[12.5px] font-semibold text-mutedbrown">{dayLabel(t.at)}</div> : null}
            {t.them ? (
              <div className="ml-auto max-w-[85%] whitespace-pre-line break-words rounded-[16px] rounded-br-[5px] px-3.5 py-2.5 text-[14.5px]" style={{ background: "var(--a-accent-faint)" }} title={when(t.at)}>
                {t.text}
              </div>
            ) : (
              <div className="mr-auto max-w-[92%]" title={when(t.at)}>
                {t.tools.length ? <div className="mb-1 pl-1 text-[12.5px] text-mutedbrown">{t.tools.join(" · ")}</div> : null}
                {t.text ? (
                  <div className="whitespace-pre-line break-words rounded-[16px] rounded-bl-[5px] px-3.5 py-2.5 text-[14.5px]" style={{ background: "var(--a-sunken)" }}>
                    {said(t.text)}
                  </div>
                ) : null}
              </div>
            )}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
