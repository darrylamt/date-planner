import { adminDataClient } from "@/lib/adminAuth";
import { ShopList, type Application, type Shop } from "@/components/admin/ShopList";

export const dynamic = "force-dynamic";

/**
 * Florists and bakers (0016), and the ones asking to join (0078). Kept apart
 * from venues because collecting a cake is an errand and not a stop.
 */
export default async function AdminVendorsPage() {
  const db = await adminDataClient();
  const [{ data: asked }, { data: shops }, { data: logins }, { data: areas }] = await Promise.all([
    db.from("vendor_applications").select("id, created_at, business_name, kind, contact_name, phone, whatsapp_phone, instagram_handle, area, note").eq("status", "new").order("created_at"),
    db.from("gift_vendors").select("id, name, kind, area_id, address, phone, whatsapp_phone, instagram_handle, lead_time_hours, is_active, gift_products(is_active, gift_variants(is_active))").order("name"),
    db.from("vendor_users").select("user_id, vendor_id, username"),
    db.from("areas").select("id, name").order("name"),
  ]);

  const login = new Map(((logins ?? []) as { user_id: string; vendor_id: string; username: string }[]).map((l) => [l.vendor_id, { userId: l.user_id, username: l.username }]));
  type Row = Omit<Shop, "products" | "login"> & { gift_products: { is_active: boolean; gift_variants: { is_active: boolean }[] }[] };
  const rows: Shop[] = ((shops ?? []) as unknown as Row[]).map(({ gift_products, ...s }) => ({
    ...s,
    // Without a size there is no price, and it is offered to nobody.
    products: gift_products.filter((p) => p.is_active && p.gift_variants.some((v) => v.is_active)).length,
    login: login.get(s.id) ?? null,
  }));
  return <ShopList applications={(asked ?? []) as Application[]} shops={rows} areas={(areas ?? []) as { id: string; name: string }[]} />;
}
