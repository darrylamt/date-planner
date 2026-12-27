import { adminDataClient } from "@/lib/adminAuth";
import { ProductList, type Product } from "@/components/admin/ProductList";

export const dynamic = "force-dynamic";

/** Flowers and cakes to collect on the way (0016): the products, whoever sells them. */
export default async function AdminGiftsPage({ searchParams }: { searchParams: { find?: string } }) {
  const db = await adminDataClient();
  const [{ data: products }, { data: shops }] = await Promise.all([
    db.from("gift_products").select("id, name, description, image_url, is_active, gift_vendors(id, name, kind), gift_variants(id, label, price_ghs, is_active, sort_order)").order("name"),
    db.from("gift_vendors").select("id, name, kind").order("name"),
  ]);
  type Row = Omit<Product, "shop" | "sizes"> & { gift_vendors: Product["shop"]; gift_variants: { id: string; label: string; price_ghs: number; is_active: boolean; sort_order: number }[] };
  const rows: Product[] = ((products ?? []) as unknown as Row[]).map(({ gift_vendors, gift_variants, ...p }) => ({
    ...p,
    shop: gift_vendors,
    sizes: gift_variants.filter((v) => v.is_active).sort((a, b) => a.sort_order - b.sort_order || Number(a.price_ghs) - Number(b.price_ghs)).map((v) => ({ id: v.id, label: v.label, price_ghs: Number(v.price_ghs) })),
  }));
  return <ProductList products={rows} shops={(shops ?? []) as Product["shop"][]} start={searchParams.find} />;
}
