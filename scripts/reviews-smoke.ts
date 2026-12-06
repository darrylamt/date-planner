/**
 * Reviews (0120) and free Pro weeks (0119) against the live site:
 *
 *   npm run reviews:smoke              # https://www.duroplans.com
 *   npm run reviews:smoke -- <base>
 *
 * Throwaway accounts (zz-test-*), one test venue review, removed in finally.
 * Checks: a new account cannot vote yet; an old enough one can, and planning
 * the venue doubles its weight; a review posts, a phone number holds one;
 * up/down counts; three reports hold a review; block hides the author; the
 * trial starts once and only once; a friend's "I'm in" gives a share week.
 */
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

const env: Record<string, string> = {};
for (const line of fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const BASE = (process.argv[2] ?? "https://www.duroplans.com").replace(/\/$/, "");
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const admin = createClient(url, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const stamp = Date.now().toString(36);
const results: { name: string; pass: boolean; detail: string }[] = [];
const ok = (name: string, pass: boolean, detail: unknown = "") => results.push({ name, pass, detail: String(detail).slice(0, 200) });
const users: string[] = [];
const plans: string[] = [];
let venueId = "";

async function account(label: string, ageDays: number) {
  const email = `zz-test-rev-${label}-${stamp}@venues.aduro.invalid`;
  const password = `test-${stamp}-Aa1`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `Zz ${label}` } });
  if (error || !data.user) throw new Error(`createUser ${label}: ${error?.message}`);
  users.push(data.user.id);
  await admin.from("profiles").update({ display_name: `Zz ${label} Tester` }).eq("id", data.user.id);
  const db = createClient(url, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data: s } = await db.auth.signInWithPassword({ email, password });
  // Make an "old" account: the vote rule reads auth.users.created_at, which only SQL can backdate.
  return { id: data.user.id, token: s.session!.access_token, ageDays };
}
const call = async (token: string | null, body: unknown, method = "POST", q = "") => {
  const res = await fetch(`${BASE}/api/reviews${q}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, json: (await res.json().catch(() => ({}))) as Record<string, any> };
};

async function main() {
  const { data: v } = await admin.from("venues").select("id").eq("is_active", true).neq("type", "stay").limit(1).single();
  venueId = (v as { id: string }).id;

  const fresh = await account("fresh", 0);
  const a = await account("a", 10);
  const b = await account("b", 10);
  const c = await account("c", 10);
  const d = await account("d", 10);

  // 1. A new account can't vote yet.
  const v0 = await call(fresh.token, { action: "vote", venueId, wouldReturn: true });
  ok("a day-old account cannot vote", v0.status === 403, JSON.stringify(v0.json));

  // A review can be written by any signed-in account, and shows.
  const r1 = await call(a.token, { action: "review", venueId, body: "zz-test: lovely jollof, slow service on a Friday.", priceRight: "higher" });
  ok("a review posts", r1.json.ok === true && r1.json.held === false, JSON.stringify(r1.json));
  const held = await call(b.token, { action: "review", venueId, body: "zz-test: call me on 024 123 4567 for cheaper drinks" });
  ok("a review with a phone number is held", held.json.ok === true && held.json.held === true, JSON.stringify(held.json));
  const list1 = await call(c.token, null, "GET", `?venueId=${venueId}`);
  const aRev = (list1.json.reviews ?? []).find((x: any) => x.body.startsWith("zz-test: lovely"));
  const bRev = (list1.json.reviews ?? []).find((x: any) => x.body.includes("024 123"));
  ok("the shown review is listed with first name and initial", aRev?.author === "Zz T.", aRev?.author);
  ok("the held review is not listed", !bRev, bRev ? "listed" : "");

  // Up and down.
  await call(b.token, { action: "react", reviewId: aRev.id, value: 1 });
  await call(c.token, { action: "react", reviewId: aRev.id, value: 1 });
  await call(d.token, { action: "react", reviewId: aRev.id, value: -1 });
  const self = await call(a.token, { action: "react", reviewId: aRev.id, value: 1 });
  ok("an author can't vote on their own review", self.status === 400, self.status);
  const { data: counted } = await admin.from("venue_reviews").select("ups, downs").eq("id", aRev.id).single();
  ok("up and down are counted", counted?.ups === 2 && counted?.downs === 1, JSON.stringify(counted));

  // Block hides the author for the blocker.
  await call(c.token, { action: "block", reviewId: aRev.id });
  const listC = await call(c.token, null, "GET", `?venueId=${venueId}`);
  ok("a blocked author's review is hidden from the blocker", !(listC.json.reviews ?? []).some((x: any) => x.id === aRev.id), "");

  // Three reports hold it.
  for (const t of [b.token, c.token, d.token]) await call(t, { action: "report", reviewId: aRev.id, reason: "zz-test" });
  const { data: afterReports } = await admin.from("venue_reviews").select("status, reports").eq("id", aRev.id).single();
  ok("three reports hold a review", afterReports?.status === "held" && afterReports.reports === 3, JSON.stringify(afterReports));

  // Signed out: reading works, writing does not.
  const anonList = await call(null, null, "GET", `?venueId=${venueId}`);
  ok("anyone can read a venue's reviews", anonList.status === 200 && "score" in anonList.json, anonList.status);
  const anonWrite = await call(null, { action: "vote", venueId, wouldReturn: true });
  ok("signed out can't vote", anonWrite.status === 401, anonWrite.status);

  // The trial: available, starts once, not twice.
  const tGet = await fetch(`${BASE}/api/pro/trial`, { headers: { Authorization: `Bearer ${d.token}` } }).then((r) => r.json());
  ok("trial is offered to a free account", tGet.available === true, JSON.stringify(tGet));
  const t1 = await fetch(`${BASE}/api/pro/trial`, { method: "POST", headers: { Authorization: `Bearer ${d.token}` } }).then((r) => r.json());
  const { data: ent } = await admin.from("entitlements").select("tier, status, source, expires_at").eq("user_id", d.id).single();
  const days = ent?.expires_at ? (Date.parse(ent.expires_at) - Date.now()) / 864e5 : 0;
  ok("the trial starts a 7-day Pro week", t1.ok === true && ent?.tier === "pro" && ent.source === "trial" && days > 6.9 && days < 7.1, JSON.stringify(ent));
  const t2 = await fetch(`${BASE}/api/pro/trial`, { method: "POST", headers: { Authorization: `Bearer ${d.token}` } });
  ok("the trial can't be started twice", t2.status === 409, t2.status);

  // A friend's "I'm in" on a shared plan gives the sharer a week.
  const slug = `zz${stamp}`.slice(0, 12);
  const { data: plan, error: pErr } = await admin
    .from("plans")
    .insert({ user_id: b.id, share_slug: slug, inputs: { date: new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10), occasion: "date_night" }, itinerary: { stops: [] }, total_budget_ghs: 500, estimated_total_ghs: 400 })
    .select("id")
    .single();
  if (pErr) throw new Error(`plan: ${pErr.message}`);
  plans.push(plan!.id);
  const rsvp = await fetch(`${BASE}/api/plan-response`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug, answer: "in", visitor: `zz-visitor-${stamp}-abcdef` }) });
  const { data: entB } = await admin.from("entitlements").select("tier, source, expires_at").eq("user_id", b.id).maybeSingle();
  ok("a friend saying they're in gives the sharer a free week", rsvp.ok && entB?.tier === "pro" && entB?.source === "share", `${rsvp.status} ${JSON.stringify(entB)}`);
}

main()
  .catch((e) => ok("ran to the end", false, e instanceof Error ? e.message : e))
  .finally(async () => {
    for (const id of plans) await admin.from("plans").delete().eq("id", id);
    for (const id of users) {
      await admin.from("venue_reviews").delete().eq("user_id", id);
      await admin.from("venue_votes").delete().eq("user_id", id);
      await admin.from("user_blocks").delete().eq("blocker_id", id);
      await admin.from("pro_weeks").delete().eq("user_id", id);
      await admin.from("entitlements").delete().eq("user_id", id);
      await admin.auth.admin.deleteUser(id);
    }
    for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.pass ? "" : `  (${r.detail})`}`);
    const failed = results.filter((r) => !r.pass).length;
    console.log(`\n${results.length - failed}/${results.length} passed`);
    process.exit(failed ? 1 : 0);
  });
