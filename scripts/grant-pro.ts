/**
 * Give somebody unlimited chat or a group plan, or take it away.
 *
 *   npm run grant -- list
 *   npm run grant -- pro you@example.com
 *   npm run grant -- free you@example.com
 *   npm run grant -- group you@example.com       a group plan (0123): their own groups, friends free
 *   npm run grant -- group-end you@example.com
 *
 * This is how testing happens before there is anything to buy, and how a
 * refund or a goodwill month gets applied afterwards. Deliberately a script
 * and not a route: until the purchase path exists, the only way to become pro
 * should be a person with database access deciding so.
 *
 * It writes with the service role, which is the only thing that can: the
 * entitlements table grants no INSERT or UPDATE to anyone signed in, because a
 * user who can edit their own row can hand themselves the paid tier and the
 * paywall becomes a suggestion.
 */
import fs from "fs";
import path from "path";

const envPath = path.join(process.cwd(), ".env.local");
if (!fs.existsSync(envPath)) {
  console.error("No .env.local found. Run from the project root.");
  process.exit(1);
}
for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z_]+)=(.*)$/);
  if (m) process.env[m[1]] = m[2].trim();
}

async function main() {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );

  /** Every account, a page at a time: one call returns fifty, and there are hundreds. */
  const everyone = async () => {
    const all: { id: string; email?: string }[] = [];
    for (let page = 1; ; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      all.push(...data.users);
      if (data.users.length < 1000) return all;
    }
  };

  const [command, email] = process.argv.slice(2);

  if (command === "list" || !command) {
    const { data } = await admin
      .from("entitlements")
      .select("user_id, tier, source, lifetime_messages_used, updated_at")
      .order("updated_at", { ascending: false });

    const rows = (data ?? []) as {
      user_id: string;
      tier: string;
      source: string | null;
      lifetime_messages_used: number;
    }[];

    if (!rows.length) {
      console.log("Nobody has chatted yet, so no entitlement rows exist.");
      return;
    }

    // The email lives on auth.users, which is not joinable from PostgREST.
    const emailOf = new Map((await everyone()).map((u) => [u.id, u.email ?? ""]));

    console.table(
      rows.map((r) => ({
        email: emailOf.get(r.user_id) ?? r.user_id,
        tier: r.tier,
        source: r.source ?? "",
        free_used: r.lifetime_messages_used,
      }))
    );
    const { data: plans } = await admin.from("group_subscriptions").select("user_id, status, source, expires_at").order("created_at");
    if (plans?.length) {
      console.log("Group plans");
      console.table(plans.map((p) => ({ email: emailOf.get(p.user_id) ?? p.user_id, status: p.status, source: p.source ?? "", until: p.expires_at ?? "no end" })));
    }
    return;
  }

  if (!["pro", "free", "group", "group-end"].includes(command)) {
    console.error('Use "list", or "pro", "free", "group" or "group-end" and an email.');
    process.exit(1);
  }
  if (!email) {
    console.error(`Which account? npm run grant -- ${command} you@example.com`);
    process.exit(1);
  }

  const user = (await everyone()).find(
    (u) => (u.email ?? "").toLowerCase() === email.toLowerCase()
  );
  if (!user) {
    console.error(`No account with the email ${email}.`);
    process.exit(1);
  }

  if (command === "group" || command === "group-end") {
    const on = command === "group";
    const { data: held } = await admin.from("group_subscriptions").select("status, source, expires_at").eq("user_id", user.id).maybeSingle();
    if (held && held.source !== "grant" && held.status !== "expired") {
      console.error(`${email} pays for a group plan in the store (until ${held.expires_at}). Change that there, not here.`);
      process.exit(1);
    }
    const { error: groupError } = await admin
      .from("group_subscriptions")
      .upsert({ user_id: user.id, status: on ? "active" : "expired", source: "grant", expires_at: null, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (groupError) throw groupError;
    console.log(on ? `${email} now has a group plan with no end date. Groups show in their app the next time it opens.` : `${email} no longer has a group plan. Their groups can still be read.`);
    return;
  }

  const { error: writeError } = await admin.from("entitlements").upsert(
    {
      user_id: user.id,
      tier: command,
      status: "active",
      source: command === "pro" ? "grant" : null,
      expires_at: null,
    },
    { onConflict: "user_id" }
  );
  if (writeError) throw writeError;

  console.log(
    command === "pro"
      ? `${email} now has unlimited chat, up to the monthly fair-use cap.`
      : `${email} is back on the free tier. Their five lifetime messages are not reset by this.`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
