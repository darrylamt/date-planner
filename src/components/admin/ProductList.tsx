"use client";

import { createClient } from "@/lib/supabase/client";
import { fold } from "@/lib/fold";
import type { GiftKind } from "@/lib/pickups";
import { AdminIcon } from "./AdminIcon";
import { Field, Tick } from "./Field";
import { ImageField } from "./ImageField";
import { Records } from "./Records";

export interface Product {
  id: string;
  name: string;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
  shop: { id: string; name: string; kind: GiftKind };
  /** Only the ones on sale. One taken off is kept behind, because somebody's plan may hold it. */
  sizes: { id: string; label: string; price_ghs: number }[];
}

interface Draft {
  name: string;
  shop: string;
  description: string;
  image_url: string;
  is_active: boolean;
  sizes: { id?: string; label: string; price: string }[];
}

const EXAMPLE: Record<GiftKind, { name: string; line: string; sizes: string[] }> = {
  flowers: { name: "Red roses", line: "Fresh red roses, wrapped and tied.", sizes: ["6 stems", "12 stems"] },
  cake: { name: "Chocolate fudge", line: "Soft chocolate sponge with fudge icing.", sizes: ["8 inch", "10 inch"] },
};
const prices = (p: Product) => p.sizes.map((s) => `${s.label} GHS ${s.price_ghs.toLocaleString("en-GB")}`).join(" · ");
/** The sizes somebody has begun to fill in. */
const typed = (d: Draft) => d.sizes.map((s) => ({ ...s, label: s.label.trim(), price: s.price.trim() })).filter((s) => s.label || s.price);

/** What people can collect on the way to a plan (0016): a bouquet or a cake, and its sizes, each with a price. */
export function ProductList({ products, shops, start }: { products: Product[]; shops: { id: string; name: string; kind: GiftKind }[]; start?: string }) {
  return (
    <Records<Product, Draft>
      rows={products}
      id={(p) => p.id}
      unit={["product", "products"]}
      placeholder="Product or shop"
      match={(p, needle) => fold(`${p.name} ${p.shop.name} ${p.shop.kind}`).includes(needle)}
      start={start}
      filters={[
        { id: "all", label: "All", test: () => true },
        { id: "picture", label: "No picture", test: (p) => p.is_active && !p.image_url },
        { id: "price", label: "No price", test: (p) => p.is_active && !p.sizes.length },
        { id: "hidden", label: "Hidden", test: (p) => !p.is_active },
      ]}
      add={shops.length ? "Add a product" : undefined}
      columns={[
        {
          label: "Product",
          cell: (p) => (
            <span className="flex items-center gap-3">
              <span className="adm-thumb !h-[44px] !w-[56px] !rounded-lg" data-empty={p.image_url ? undefined : ""}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {p.image_url ? <img src={p.image_url} alt="" loading="lazy" /> : <AdminIcon name="camera" size={16} />}
              </span>
              {p.name}
            </span>
          ),
        },
        { label: "Shop", cell: (p) => p.shop.name },
        { label: "Sizes", cell: (p) => prices(p) || null },
      ]}
      under={(p) => [p.shop.name, prices(p)].filter(Boolean).join(" · ")}
      tags={(p) =>
        !p.is_active ? (
          <span className="badge b-off">Hidden</span>
        ) : (
          <>
            {p.sizes.length ? null : <span className="badge b-stale">No price</span>}
            {p.image_url ? null : <span className="badge b-stale">No picture</span>}
          </>
        )
      }
      dim={(p) => !p.is_active}
      empty={shops.length ? "No products yet." : "Add a shop first, under Shops."}
      title={(p) => p.name}
      note={(p) => p.shop.name}
      draft={(p) => ({
        name: p?.name ?? "",
        shop: p?.shop.id ?? shops[0]?.id ?? "",
        description: p?.description ?? "",
        image_url: p?.image_url ?? "",
        is_active: p?.is_active ?? true,
        sizes: p?.sizes.map((s) => ({ id: s.id, label: s.label, price: String(s.price_ghs) })) ?? [{ label: "", price: "" }],
      })}
      form={(d, set, p) => {
        const example = EXAMPLE[p?.shop.kind ?? shops.find((s) => s.id === d.shop)?.kind ?? "flowers"];
        const size = (i: number, patch: Partial<Draft["sizes"][number]>) => set({ sizes: d.sizes.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
        return (
          <>
            <div className="md:col-span-2">
              <ImageField label="Picture" value={d.image_url} onChange={(image_url) => set({ image_url })} folder="gifts" />
            </div>
            <Field label="Name" wide={Boolean(p)}>
              <input className="inp" maxLength={60} placeholder={example.name} value={d.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            {p ? null : (
              <Field label="Shop">
                <select className="inp" value={d.shop} onChange={(e) => set({ shop: e.target.value })}>
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label="Sizes and prices" wide>
              <div className="grid gap-2">
                {d.sizes.map((s, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input className="inp min-w-0 flex-1" aria-label={`Size ${i + 1}`} maxLength={30} placeholder={example.sizes[i % 2]} value={s.label} onChange={(e) => size(i, { label: e.target.value })} />
                    <label className="adm-price !h-[38px] shrink-0">
                      <span>GHS</span>
                      <input inputMode="decimal" aria-label={`Price of size ${i + 1}`} placeholder="250" value={s.price} onChange={(e) => size(i, { price: e.target.value.replace(/[^\d.]/g, "") })} />
                    </label>
                    <button type="button" className="adm-icon-btn shrink-0" aria-label={`Take size ${i + 1} off`} disabled={d.sizes.length === 1} onClick={() => set({ sizes: d.sizes.filter((_, j) => j !== i) })}>
                      <AdminIcon name="x" size={16} />
                    </button>
                  </div>
                ))}
                <button type="button" className="adm-quiet !-ml-2.5 w-fit" onClick={() => set({ sizes: [...d.sizes, { label: "", price: "" }] })}>
                  <AdminIcon name="plus" size={14} /> Another size
                </button>
              </div>
            </Field>
            <Field label="In a sentence" wide>
              <textarea className="ta min-h-[70px]" maxLength={240} placeholder={example.line} value={d.description} onChange={(e) => set({ description: e.target.value })} />
            </Field>
            {p ? (
              <Tick checked={d.is_active} onChange={(is_active) => set({ is_active })}>
                People can pick it
              </Tick>
            ) : null}
          </>
        );
      }}
      problem={(d) => {
        if (d.name.trim().length < 2) return "Give it a name.";
        const sizes = typed(d);
        if (!sizes.length) return "Add at least one size with its price.";
        return sizes.some((s) => !s.label || !(Number(s.price) > 0)) ? "Every size needs a name and a price above 0." : null;
      }}
      save={saveProduct}
    />
  );
}

/** Saves the product and its sizes. A size that goes is hidden and never deleted: plans people saved point at it. */
async function saveProduct(d: Draft, p: Product | null): Promise<string | null> {
  const db = createClient();
  const row = { name: d.name.trim(), description: d.description.trim() || null, image_url: d.image_url.trim() || null, is_active: d.is_active };
  let id = p?.id;
  if (id) {
    const { error } = await db.from("gift_products").update(row).eq("id", id);
    if (error) return error.message;
  } else {
    const { data, error } = await db.from("gift_products").insert({ ...row, vendor_id: d.shop }).select("id").single();
    if (error || !data) return error?.message ?? "That didn't save. Try again.";
    id = data.id as string;
  }

  const sizes = typed(d);
  const kept = new Set(sizes.map((s) => s.id));
  const saved = await Promise.all([
    ...sizes.map((s, i) => {
      const size = { label: s.label, price_ghs: Number(s.price), sort_order: i, is_active: true, magnitude: Number(s.label.match(/\d+/)?.[0]) || null };
      return s.id ? db.from("gift_variants").update(size).eq("id", s.id) : db.from("gift_variants").insert({ ...size, product_id: id });
    }),
    ...(p?.sizes ?? []).filter((s) => !kept.has(s.id)).map((s) => db.from("gift_variants").update({ is_active: false }).eq("id", s.id)),
  ]);
  const failed = saved.find((x) => x.error)?.error;
  // A new one without all its sizes comes back out, so pressing Add again doesn't leave two.
  if (failed && !p) await db.from("gift_products").delete().eq("id", id);
  return failed?.message ?? null;
}
