import Link from "next/link";
import { notFound } from "next/navigation";
import { adminDataClient } from "@/lib/adminAuth";
import { durobotConversation } from "@/lib/durobotStats";

export const dynamic = "force-dynamic";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Africa/Accra", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/* One Durobot conversation, read through: the person's words, Durobot's replies, and the tools it used. */
export default async function AdminDurobotConversation({ params }: { params: { id: string } }) {
  if (!/^[0-9a-f-]{36}$/i.test(params.id)) notFound();
  const db = await adminDataClient();
  const c = await durobotConversation(db, params.id);
  if (!c) notFound();
  return (
    <div className="max-w-[760px]">
      <Link href="/admin/durobot" className="text-[13px] text-mutedbrown hover:underline">
        ← Durobot
      </Link>
      <h1 className="mt-2 font-display text-[22px] font-bold">{c.title || "Conversation"}</h1>
      <p className="text-[13px] text-mutedbrown">
        {c.who} · started {when(c.startedAt)}
      </p>
      <div className="mt-5 grid gap-3">
        {c.turns.map((t, i) => (
          <div key={i} className={`rounded-xl p-3 text-[14px] ${t.role === "user" ? "ml-10 bg-flame/10" : "mr-10 border border-line"}`}>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-mutedbrown">
              {t.role === "user" ? "Them" : "Durobot"} · {when(t.at)}
            </div>
            {t.text ? <div className="whitespace-pre-line">{t.text}</div> : null}
            {t.role === "assistant" && t.tools.length ? <div className="mt-1 text-[12px] text-mutedbrown">Used: {t.tools.join(", ")}</div> : null}
          </div>
        ))}
      </div>
    </div>
  );
}
