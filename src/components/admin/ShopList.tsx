"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { fold } from "@/lib/fold";
import { leadTimeLabel, type GiftKind } from "@/lib/pickups";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Card } from "./Card";
import { Field, Tick } from "./Field";
import { Handover, LoginBox, UsernameField, usernameFor, usernameProblem, type Letter, type Login } from "./Logins";
import { Seg } from "./Pills";
import { Records, askFor, postTo } from "./Records";

export interface Application {
  id: string;
  created_at: string;
  business_name: string;
  kind: GiftKind;
  contact_name: string | null;
  phone: string;
  whatsapp_phone: string | null;
  instagram_handle: string | null;
  area: string | null;
  note: string | null;
}

export interface Shop {
  id: string;
  name: string;
  kind: GiftKind;
  area_id: string | null;
  address: string | null;
  phone: string | null;
  whatsapp_phone: string | null;
  instagram_handle: string | null;
  lead_time_hours: number;
  is_active: boolean;
  /** Products people can pick today. */
  products: number;
  login: { userId: string; username: string } | null;
}

const ROUTE = "/api/admin/vendor-login";
const SELLS: { id: GiftKind; label: string }[] = [
  { id: "flowers", label: "Flowers" },
  { id: "cake", label: "Cakes" },
];
const sells = (k: GiftKind) => SELLS.find((s) => s.id === k)?.label ?? k;
/** In hours. Flowers are same day nearly everywhere; a decorated cake hardly ever is. */
const NOTICE = [0, 24, 48, 72, 96, 120, 168];

const letter: Letter = (l, site) =>
  `You're on Duro!\n\nAdd your products and prices at ${site}/vendor/login\nUsername: ${l.username}\nPassword: ${l.password}\n\nOnce you add a product with a price, people planning birthdays and dates can add it to their plan.`;

const shopDraft = (s: Shop | null) => ({
  name: s?.name ?? "",
  kind: s?.kind ?? ("flowers" as GiftKind),
  area_id: s?.area_id ?? "",
  address: s?.address ?? "",
  phone: s?.phone ?? "",
  whatsapp_phone: s?.whatsapp_phone ?? "",
  instagram_handle: s?.instagram_handle ?? "",
  lead_time_hours: s?.lead_time_hours ?? 0,
  is_active: s?.is_active ?? true,
});

/** Shops that asked to join, and the ones that are in, with their logins (0016, 0078). */
export function ShopList({ applications, shops, areas }: { applications: Application[]; shops: Shop[]; areas: { id: string; name: string }[] }) {
  const [made, setMade] = useState<Login | null>(null);
  const areaName = new Map(areas.map((a) => [a.id, a.name]));
  return (
    <>
      {made ? <Handover login={made} letter={letter} onDone={() => setMade(null)} /> : null}
      {applications.length ? (
        <section className="mb-7">
          <h2 className="adm-section-title mb-3">Want to join</h2>
          <div className="grid gap-3">
            {applications.map((a) => (
              <Applied key={a.id} a={a} onMade={setMade} />
            ))}
          </div>
        </section>
      ) : null}
      <Records<Shop, ReturnType<typeof shopDraft>>
        rows={shops}
        id={(s) => s.id}
        unit={["shop", "shops"]}
        placeholder="Shop or area"
        match={(s, needle) => fold(`${s.name} ${areaName.get(s.area_id ?? "") ?? ""} ${sells(s.kind)}`).includes(needle)}
        add="Add a shop"
        columns={[
          { label: "Shop", cell: (s) => s.name },
          { label: "Sells", cell: (s) => sells(s.kind) },
          { label: "Area", cell: (s) => areaName.get(s.area_id ?? "") ?? null },
          { label: "Notice", cell: (s) => leadTimeLabel(s.lead_time_hours), className: "whitespace-nowrap" },
          { label: "Products", cell: (s) => s.products || null, className: "tabular-nums" },
          { label: "Login", cell: (s) => s.login?.username ?? null },
        ]}
        under={(s) => [sells(s.kind), areaName.get(s.area_id ?? ""), `${s.products} product${s.products === 1 ? "" : "s"}`].filter(Boolean).join(" · ")}
        tags={(s) => (!s.is_active ? <span className="badge b-off">Hidden</span> : s.products ? null : <span className="badge b-stale">No products</span>)}
        dim={(s) => !s.is_active}
        empty="No shops yet."
        title={(s) => s.name}
        draft={shopDraft}
        form={(d, set, s) => (
          <>
            <Field label="Name" wide>
              <input className="inp" maxLength={80} placeholder="Kwame's Flowers" value={d.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field label="Sells">
              <div>
                {/* A new baker starts at two days' notice, a new florist at none. */}
                <Seg options={SELLS} current={d.kind} onPick={(k) => set({ kind: k as GiftKind, ...(s ? {} : { lead_time_hours: k === "cake" ? 48 : 0 }) })} label="Sells" />
              </div>
            </Field>
            <Field label="Notice they need" help="Nothing of theirs is offered for a plan sooner than this.">
              <select className="inp" value={d.lead_time_hours} onChange={(e) => set({ lead_time_hours: Number(e.target.value) })}>
                {[...new Set([...NOTICE, d.lead_time_hours])]
                  .sort((a, b) => a - b)
                  .map((h) => (
                    <option key={h} value={h}>
                      {leadTimeLabel(h)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Phone">
              <input className="inp" type="tel" maxLength={30} value={d.phone} onChange={(e) => set({ phone: e.target.value })} />
            </Field>
            <Field label="WhatsApp" help="Only if they take orders there. Empty means people ring them.">
              <input className="inp" type="tel" maxLength={30} value={d.whatsapp_phone} onChange={(e) => set({ whatsapp_phone: e.target.value })} />
            </Field>
            <Field label="Area">
              <select className="inp" value={d.area_id} onChange={(e) => set({ area_id: e.target.value })}>
                <option value="">Not said</option>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Instagram">
              <input className="inp" maxLength={60} placeholder="kwamesflowers" value={d.instagram_handle} onChange={(e) => set({ instagram_handle: e.target.value.trim().replace(/^@/, "") })} />
            </Field>
            <Field label="Address" wide>
              <input className="inp" maxLength={200} value={d.address} onChange={(e) => set({ address: e.target.value })} />
            </Field>
            {s ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 md:col-span-2">
                  <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
                    People can order from it
                  </Tick>
                  {s.products ? (
                    <AdminLink href={`/admin/gifts?find=${encodeURIComponent(s.name)}`} className="adm-quiet max-md:!-ml-2.5">
                      See its products <AdminIcon name="arrow" size={14} />
                    </AdminLink>
                  ) : null}
                </div>
                <ShopLogin shop={s} />
              </>
            ) : null}
          </>
        )}
        problem={(d) => (d.name.trim().length < 2 ? "Type the shop's name." : !d.phone.trim() && !d.whatsapp_phone.trim() ? "Add a number: people order by calling or messaging." : null)}
        save={async (d, s) => {
          const row = {
            name: d.name.trim(),
            kind: d.kind,
            area_id: d.area_id || null,
            address: d.address.trim() || null,
            phone: d.phone.trim() || null,
            whatsapp_phone: d.whatsapp_phone.trim() || null,
            instagram_handle: d.instagram_handle || null,
            lead_time_hours: d.lead_time_hours,
            is_active: d.is_active,
          };
          const db = createClient().from("gift_vendors");
          const { error } = s ? await db.update(row).eq("id", s.id) : await db.insert(row);
          return error?.message ?? null;
        }}
      />
    </>
  );
}

/** A shop's own login: a new password, taking it away, or making the first one. */
function ShopLogin({ shop }: { shop: Shop }) {
  const router = useRouter();
  const [typed, setTyped] = useState<string | null>(null);
  const [made, setMade] = useState<Login | null>(null);
  const [error, setError] = useState<string | null>(null);
  const username = typed ?? usernameFor(shop.name);

  async function make() {
    const wrong = usernameProblem(username);
    if (wrong) return setError(wrong);
    const said = await askFor<Login>(ROUTE, { action: "issue", vendorId: shop.id, username });
    if (said.error !== null) return setError(said.error);
    setError(null);
    setMade({ username: said.data.username, password: said.data.password });
    router.refresh();
  }

  async function takeAway(login: { userId: string; username: string }) {
    if (!window.confirm(`Take ${login.username}'s login away? ${shop.name} and its products stay, and only admins can change them.`)) return;
    const wrong = await postTo(ROUTE, { action: "revoke", userId: login.userId });
    setError(wrong);
    if (!wrong) router.refresh();
  }

  return (
    <div className="grid grid-cols-1 gap-2 md:col-span-2">
      {made ? (
        <div className="[&>section]:mb-0">
          <Handover login={made} letter={letter} onDone={() => setMade(null)} />
        </div>
      ) : shop.login ? (
        <LoginBox username={shop.login.username} url={ROUTE} body={{ action: "reset", userId: shop.login.userId }} letter={letter}>
          <button type="button" className="btn2 !h-[38px] px-3 text-[13.5px] !text-staletext" onClick={() => void takeAway(shop.login!)}>
            Take away
          </button>
        </LoginBox>
      ) : (
        <div className="grid items-end gap-x-4 gap-y-2 md:grid-cols-2">
          <UsernameField value={typed} from={shop.name} onChange={setTyped} help="With a login the shop adds its own products and prices." />
          <button type="button" className="btn2 !h-[38px] w-fit px-4 text-[13.5px]" onClick={() => void make()}>
            Make a login
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="text-[13.5px] font-semibold text-staletext">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A shop that asked to join on the website. What it adds goes live at once, so the check is now. */
function Applied({ a, onMade }: { a: Application; onMade: (l: Login) => void }) {
  const router = useRouter();
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const username = typed ?? usernameFor(a.business_name);

  async function answer(body: Record<string, unknown>) {
    setError(null);
    const said = await askFor<Partial<Login>>(ROUTE, { ...body, applicationId: a.id });
    if (said.error !== null) return setError(said.error);
    if (said.data.username && said.data.password) onMade({ username: said.data.username, password: said.data.password });
    router.refresh();
  }

  return (
    <Card title={a.business_name} tag={sells(a.kind)} when={a.created_at}>
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[14px]">
        {a.contact_name ? <span>{a.contact_name}</span> : null}
        <a href={`tel:${a.phone}`} className="tabular-nums underline">
          {a.phone}
        </a>
        {a.whatsapp_phone && a.whatsapp_phone !== a.phone ? <span className="tabular-nums">WhatsApp {a.whatsapp_phone}</span> : null}
        {a.instagram_handle ? (
          <a href={`https://instagram.com/${a.instagram_handle.replace(/^@/, "")}`} target="_blank" rel="noreferrer" className="underline">
            @{a.instagram_handle.replace(/^@/, "")}
          </a>
        ) : null}
        {a.area ? <span className="text-mutedbrown">{a.area}</span> : null}
      </div>
      {a.note ? <p className="mt-2 whitespace-pre-wrap rounded-lg bg-sand px-3 py-2 text-[13.5px]">{a.note}</p> : null}
      <div className="mt-3.5 flex flex-wrap items-end gap-2">
        <div className="w-full sm:w-[230px]">
          <UsernameField value={typed} from={a.business_name} onChange={setTyped} />
        </div>
        <button type="button" className="btn !h-[38px] px-4 text-[13.5px]" onClick={() => void (usernameProblem(username) ? setError(usernameProblem(username)) : answer({ action: "approve", username }))}>
          Let it in
        </button>
        <button type="button" className="btn2 !h-[38px] px-4 text-[13.5px]" onClick={() => window.confirm(`Turn ${a.business_name} away? Nothing is sent to them, so tell them yourself.`) && void answer({ action: "decline" })}>
          Not this one
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[13.5px] font-semibold text-staletext">
          {error}
        </p>
      ) : null}
    </Card>
  );
}
