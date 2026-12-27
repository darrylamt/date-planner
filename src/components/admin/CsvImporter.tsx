"use client";

import { useRouter } from "next/navigation";
import { itemKey, parseClock, parseDays } from "@/lib/menuTiming";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ensureAreaId } from "@/lib/areas";
import { csvToObjects } from "@/lib/csv";
import { MenuReaderPanel } from "@/components/admin/MenuReaderPanel";
import { AdminIcon } from "./AdminIcon";
import { priceKnown } from "./priceKnown";
import { Seg } from "./Pills";
import { TableBox } from "./TableControls";
import { MENU_CATEGORIES, dishLabels, normaliseCategory, understoodKey } from "@/lib/catalog";
import { fold } from "@/lib/fold";
import type { Area } from "@/lib/types";

type Mode = "venues" | "menu_items" | "enrich";

const MODES: { id: Mode; label: string }[] = [
  { id: "menu_items", label: "Dishes" },
  { id: "venues", label: "New venues" },
  { id: "enrich", label: "Fill in venues" },
];

/** The first line of each kind of file, and what is worth knowing about it. */
const COLUMNS: Record<Mode, { header: string; notes: React.ReactNode[] }> = {
  menu_items: {
    header: "venue,name,category,price_ghs,notes,days,from,to,alcoholic,dietary",
    notes: [
      <>
        <b>category</b>: mains, starters, drinks and the like all land in the right place.
      </>,
      <>
        <b>alcoholic</b>: yes or no. Say no for juices, mocktails and soft drinks, or they stay out of alcohol-free plans.
      </>,
      <>
        <b>dietary</b>: only what the menu prints, like Vegan.
      </>,
      <>
        <b>days, from, to</b>: when a price applies, like Mon-Thu or weekends, 16:00. List the same thing once for each price.
      </>,
      <>
        A wine or spirit priced for the whole bottle needs (Bottle) in its name, or plans take it as one person&apos;s drink.
      </>,
      <>
        For activities, add <code>covers_people,min_players,max_players,duration_minutes,min_age,requires_gear</code>. covers_people is how many one price is for: a GHS 30 table for two is 30 with 2, not 30 each.
      </>,
      <>
        <b>role, time, type, drink, tags</b>: what the dish is, from the menu prompt. Left out, Gemini reads it overnight.
      </>,
    ],
  },
  venues: {
    header: "name,type,area,price_band,avg_cost_per_person_ghs,description,vibe_tags,best_for,reservation_required,dress_code,instagram_handle,phone,google_maps_url,image_url,lat,lng",
    notes: [
      <>
        <b>vibe_tags, best_for</b>: separate each one with a semicolon.
      </>,
      <>
        <b>area</b>: a new name makes a new area.
      </>,
      <>
        <b>phone</b>: waits under Phone numbers until you approve it.
      </>,
    ],
  },
  enrich: {
    header: "name,description,vibe_tags,best_for,cuisines,dress_code,instagram_handle,google_maps_url,lat,lng,phone",
    notes: [
      <>The name has to match a venue we have. Only the columns in the file are changed, and an empty box changes nothing.</>,
      <>
        <b>lat, lng, phone</b> fill a gap and never replace what is there. A phone waits under Phone numbers until you approve it.
      </>,
    ],
  },
};

/**
 * CSV import for venues and menu items.
 * Venues CSV headers:
 *   name,type,area,price_band,avg_cost_per_person_ghs,description,vibe_tags,best_for,
 *   reservation_required,dress_code,instagram_handle,phone,google_maps_url,image_url,lat,lng
 * Menu items CSV headers:
 *   venue,name,category,price_ghs,notes   (venue = exact venue name)
 *   optional: days,from,to,alcoholic,dietary,role,time,type,drink,tags
 */
export function CsvImporter({
  areas,
  venues,
  onlyVenue,
}: {
  areas: Area[];
  venues: { id: string; name: string; hasPin?: boolean; hasPhone?: boolean }[];
  /**
   * On a venue's own menu page (Admin → Menus → a venue, owner 24 Nov 2026):
   * menu items only, every row filed under this venue, the venue column
   * optional, and the photo reader starting with it chosen.
   */
  onlyVenue?: { id: string; name: string };
}) {
  const router = useRouter();
  const supabase = createClient();
  const [mode, setMode] = useState<Mode>("menu_items");
  const [report, setReport] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  /** What a long import is doing right now, so a wait never looks like a hang. */
  const [progress, setProgress] = useState<string | null>(null);
  /*
   * What a file would do, held back until somebody says go.
   *
   * Choosing a file used to write it straight into the catalogue. There was no
   * way to see that a column had shifted, that every venue name had missed, or
   * that you had picked last week's file, until it was already in and the
   * report was the first you heard of it. Every check this screen already
   * performed ran before the insert; it simply did not stop to show anybody.
   */
  const [raw, setRaw] = useState("");
  const [staged, setStaged] = useState<{
    rows: { row: number; values: Record<string, unknown> }[];
    log: string[];
  } | null>(null);

  /**
   * Read a CSV, and either report what it would do or do it.
   *
   * One function for both so the preview cannot drift from the import: what
   * you are shown is produced by the code that writes, stopped one step
   * earlier, rather than by a second implementation that agrees with it today.
   */
  async function run(text: string, dryRun: boolean) {
    try {
      await runInner(text, dryRun);
    } catch (e) {
      // Never leave the screen spinning: whatever went wrong, say it.
      setReport((r) => [`Something went wrong: ${e instanceof Error ? e.message : String(e)}`, ...r]);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function runInner(text: string, dryRun: boolean) {
    setBusy(true);
    setReport([]);
    if (dryRun) setStaged(null);
    const rows = csvToObjects(text);
    const log: string[] = [];
    const mapped = new Map<string, string>();
    let ok = 0;
    /** Dishes that were on the menu already, given the file's price. */
    let updated = 0;

    /*
     * Rows are collected and written in batches.
     *
     * This used to be one insert per row inside the loop, so a 106-line menu
     * was 106 round trips to Supabase and a 600-line one was 600. On a
     * connection in Accra that is most of a minute of waiting for work the
     * database does in well under a second.
     */
    const pending: { row: number; values: Record<string, unknown> }[] = [];

    /**
     * Write in chunks, and fall back to one at a time only where it breaks.
     *
     * A batch insert reports one error for the whole batch and does not say
     * which row caused it, which would have thrown away the per-row messages
     * that make this screen usable. So a failing chunk is retried row by row:
     * the fast path stays fast, and the slow path only runs over rows that are
     * actually wrong.
     */
    async function insertInChunks(
      table: "venues" | "menu_items",
      items: { row: number; values: Record<string, unknown> }[],
      out: string[]
    ): Promise<number> {
      const SIZE = 250;
      let written = 0;

      for (let at = 0; at < items.length; at += SIZE) {
        const chunk = items.slice(at, at + SIZE);
        setProgress(`Writing ${Math.min(at + chunk.length, items.length)} of ${items.length}…`);
        const { error } = await supabase.from(table).insert(chunk.map((c) => c.values));
        if (!error) {
          written += chunk.length;
          continue;
        }

        /*
         * Row by row, but not forever. When the database refuses everything
         * for one reason (a broken trigger did, after 0078), retrying three
         * hundred rows one at a time is minutes of spinner that ends in the
         * same message three hundred times. If the first few singles fail
         * exactly as the batch did, it is the batch, not the rows: say so once
         * and stop.
         */
        let sameFailures = 0;
        for (const [n, one] of chunk.entries()) {
          setProgress(`Checking row ${n + 1} of ${chunk.length} in a batch that failed…`);
          const { error: rowError } = await supabase.from(table).insert(one.values);
          if (rowError) {
            out.push(`Row ${one.row} (${String(one.values.name)}): ${rowError.message}`);
            sameFailures = rowError.message === error.message ? sameFailures + 1 : 0;
            if (sameFailures >= 5 && written === 0) {
              out.unshift(
                `Stopped: every row is failing with "${error.message}". Nothing in this batch was written. ` +
                  `This is the database refusing the import, not a problem with the file.`
              );
              return written;
            }
          } else {
            written += 1;
            sameFailures = 0;
          }
        }
      }
      return written;
    }

    /*
     * Filling in what a venue already has a row for.
     *
     * The venues mode inserts, which is right for a new place and wrong for
     * the job this was actually wanted for: taking a description, a set of
     * vibe tags and a dress code for 190 venues that already exist and
     * putting them on the rows that already exist. Run through the insert
     * path that is 190 duplicates.
     *
     * So: match by name, update only the columns the file actually carries,
     * and never blank a populated field with an empty cell. A research pass
     * that found nothing about a venue should leave it exactly as it was, and
     * a spreadsheet full of empty columns is the normal shape of that.
     */
    if (mode === "enrich") {
      const byName = new Map(
        venues.map((v) => [fold(v.name.trim()), v.id] as [string, string])
      );
      const known = new Map(venues.map((v) => [v.id, v]));

      /** Only the columns a research pass is allowed to touch. */
      const TEXT = ["description", "dress_code", "instagram_handle", "google_maps_url"] as const;
      const LIST = ["vibe_tags", "best_for", "cuisines"] as const;

      const updates: { row: number; id: string; values: Record<string, unknown> }[] = [];
      let unmatched = 0;

      for (const [i, r] of rows.entries()) {
        const id = byName.get(fold((r.name ?? "").trim()));
        if (!id) {
          if ((r.name ?? "").trim()) {
            log.push(`Row ${i + 2}: no venue called "${r.name}"`);
            unmatched += 1;
          }
          continue;
        }

        const values: Record<string, unknown> = {};
        for (const key of TEXT) {
          const raw = (r[key] ?? "").trim();
          if (raw) values[key] = raw;
        }
        for (const key of LIST) {
          const parts = (r[key] ?? "")
            .split(/[;|,]/)
            .map((x) => x.trim().toLowerCase())
            .filter(Boolean);
          if (parts.length) values[key] = parts;
        }
        /*
         * A pin, only where there is none. A pin prices every ride to and
         * from the venue, so a researched one never replaces one somebody
         * placed, and one outside Ghana is a transcription slip, not a place.
         */
        const lat = Number((r.lat ?? "").trim());
        const lng = Number((r.lng ?? "").trim());
        if ((r.lat ?? "").trim() && (r.lng ?? "").trim() && !known.get(id)?.hasPin) {
          if (lat >= 4.5 && lat <= 11.2 && lng >= -3.3 && lng <= 1.3) {
            values.lat = lat;
            values.lng = lng;
          } else {
            log.push(`Row ${i + 2} (${r.name}): pin ${r.lat}, ${r.lng} is not in Ghana, left out`);
          }
        }
        /*
         * A number, only where there is none, and into the approval queue
         * rather than live: the reservation flow dials it under our name, so
         * a person checks it at /admin/phones first, as with every other
         * number read off the internet.
         */
        const phone = (r.phone ?? "").trim();
        if (phone && !known.get(id)?.hasPhone) {
          values.phone_pending = phone;
          values.phone_status = "pending";
          values.phone_source = "Research import, unreviewed";
        }
        /*
         * aesthetics is ours, not the researcher's, and price_band decides
         * which budgets a venue appears in. Both stay out of this on purpose:
         * a model guessing at either would quietly re-rank the catalogue.
         */
        if (!Object.keys(values).length) continue;
        updates.push({ row: i + 2, id, values });
      }

      log.unshift(
        `${updates.length} venues to fill in, ${unmatched} names not recognised, ` +
          `${rows.length - updates.length - unmatched} rows with nothing new.`
      );

      if (dryRun) {
        // Shown by name, and with the button that saves them: this used to stop at the count.
        const called = new Map(venues.map((v) => [v.id, v.name]));
        setStaged({ rows: updates.map((u) => ({ row: u.row, values: { venue: called.get(u.id), ...u.values } })), log: log.slice(1) });
        setReport(log);
        setBusy(false);
        return;
      }

      for (const u of updates) {
        // One at a time, because each row sets a different set of columns.
        const { error } = await supabase.from("venues").update(u.values).eq("id", u.id);
        if (error) log.push(`Row ${u.row}: ${error.message}`);
        else ok += 1;
      }

      log.push(`Filled in ${ok} venues.`);
      setStaged(null);
      setRaw("");
      setReport(log);
      setBusy(false);
      router.refresh();
      return;
    }

    if (mode === "venues") {
      // Areas are created on demand, so a spreadsheet can introduce a new
      // neighbourhood without a separate trip to /admin/areas first.
      const areaByName = new Map(areas.map((a) => [a.name.toLowerCase(), a.id] as [string, string]));

      async function areaIdFor(name: string): Promise<string | null> {
        const key = (name ?? "").trim().toLowerCase();
        if (!key) return null;
        const known = areaByName.get(key);
        if (known) return known;
        const resolved = await ensureAreaId(supabase, name);
        if (!resolved) return null;
        areaByName.set(key, resolved.id);
        if (resolved.created) log.push(`Created area "${name.trim()}"`);
        return resolved.id;
      }
      for (const [i, r] of rows.entries()) {
        const areaId = await areaIdFor(r.area ?? "");
        if (!r.name || !areaId) {
          log.push(`Row ${i + 2}: skipped, missing name or unknown area "${r.area}"`);
          continue;
        }
        pending.push({
          row: i + 2,
          values: {
          name: r.name,
          type: r.type || "restaurant",
          area_id: areaId,
          price_band: r.price_band || "mid",
          avg_cost_per_person_ghs: readPrice(r.avg_cost_per_person_ghs) ?? 0,
          description: r.description || "",
          vibe_tags: (r.vibe_tags ?? "").split(/[;|]/).map((s) => s.trim()).filter(Boolean),
          best_for: (r.best_for ?? "").split(/[;|]/).map((s) => s.trim()).filter(Boolean),
          reservation_required: /^(true|yes|1)$/i.test(r.reservation_required ?? ""),
          dress_code: r.dress_code || null,
          instagram_handle: r.instagram_handle || null,
          // Imported numbers are proposals, never live. The reservation flow
          // dials `phone` under our own name, so it needs a human first.
          phone_pending: r.phone || null,
          phone_status: r.phone ? "pending" : "none",
          phone_source: "CSV import, unreviewed",
          google_maps_url: r.google_maps_url || null,
          image_url: r.image_url || null,
          lat: r.lat ? Number(r.lat) : null,
          lng: r.lng ? Number(r.lng) : null,
          },
        });
      }

      if (dryRun) {
        setStaged({ rows: pending, log });
        setReport(log);
        setBusy(false);
        return;
      }
      ok += await insertInChunks("venues", pending, log);
    } else {
      const venueByName = new Map(
        venues.map((v) => [fold(v.name.trim()), v.id] as [string, string])
      );

      /*
       * Matching is an exact name match, lower-cased and trimmed. No fuzzy
       * matching on purpose: guessing that "Tea Baa" meant "Tea Baa GH" is the
       * kind of helpfulness that silently files a hundred dishes under the
       * wrong restaurant. When it misses, the nearest names are offered so the
       * fix is obvious rather than a hunt.
       */
      const nearest = (typed: string): string => {
        const key = fold(typed.trim());
        if (!key) return "";
        const close = venues
          .map((v) => v.name)
          .filter((n) => {
            const low = fold(n);
            return low.includes(key) || key.includes(low);
          })
          .slice(0, 3);
        return close.length ? `. Did you mean ${close.join(", ")}?` : "";
      };

      for (const [i, r] of rows.entries()) {
        // On a venue's own page every row is that venue's, whatever the column says or if there is none.
        const venueId = onlyVenue ? onlyVenue.id : venueByName.get(fold((r.venue ?? "").trim()));
        if (!r.name) {
          log.push(`Row ${i + 2}: skipped, no item name`);
          continue;
        }
        if (!venueId) {
          log.push(`Row ${i + 2}: no venue called "${r.venue}"${nearest(r.venue ?? "")}`);
          continue;
        }

        /*
         * A spreadsheet says "Burgers"; the enum says "main". Sending the raw
         * text failed every row with a Postgres enum error that told nobody
         * what to change.
         */
        const category = normaliseCategory(r.category);
        if (!category) {
          log.push(
            `Row ${i + 2} (${r.name}): "${r.category}" is not a category we know. ` +
              `Use one of ${MENU_CATEGORIES.join(", ")}.`
          );
          continue;
        }
        /*
         * No price, no dish. This was `Number(price) || 0`, which put "GHS 85"
         * and an empty box on the menu alike at GHS 0 (found 27 Dec 2026). A
         * thing that is free says 0.
         */
        const price = readPrice(r.price_ghs);
        if (price === null) {
          log.push(`Row ${i + 2} (${r.name}): left out, ${(r.price_ghs ?? "").trim() ? `"${r.price_ghs}" is not one price` : "it has no price"}`);
          continue;
        }
        // Reading "Burgers" as a main is a guess, and a guess belongs on the
        // screen rather than quietly in the data.
        if (r.category && r.category.trim().toLowerCase() !== category) {
          mapped.set(r.category.trim(), category);
        }

        /*
         * Optional columns. A spreadsheet of food will not have them and does
         * not need them; an arcade price list lives or dies on covers_people,
         * because a GHS 30 foosball table billed per head charges a couple 60.
         */
        const num = (raw: string | undefined): number | null => {
          const n = Number((raw ?? "").trim());
          return raw && raw.trim() !== "" && Number.isFinite(n) ? n : null;
        };

        pending.push({
          row: i + 2,
          values: {
            venue_id: venueId,
            name: r.name,
            category,
            price_ghs: price,
            notes: r.notes || null,
            covers_people: Math.max(1, num(r.covers_people) ?? 1),
            min_players: num(r.min_players),
            max_players: num(r.max_players),
            duration_minutes: num(r.duration_minutes),
            min_age: num(r.min_age),
            requires_gear: r.requires_gear || null,
            /*
             * Whether a drink has alcohol in it. Optional: blank leaves it
             * unknown, which keeps it out of alcohol-free plans, so a list
             * of juices and mocktails should say no.
             */
            ...(yesNo(r.alcoholic) !== null ? { is_alcoholic: yesNo(r.alcoholic) } : {}),
            /*
             * What the menu itself prints about the dish: "Vegan",
             * "Vegetarian", "Contains nuts". Durobot quotes it as the menu's
             * words and never extends it. Not a judgement anybody here made
             * about the food, so it is kept as printed.
             */
            ...(r.dietary?.trim() ? { dietary_note: r.dietary.trim().slice(0, 80) } : {}),
            /*
             * When the price applies. All three optional and all three
             * independent: a weekend price, an evening price, or a Friday
             * evening price. Blank is every day, all day.
             */
            ...(r.days?.trim() ? { available_days: parseDays(r.days) } : {}),
            ...(r.from?.trim() ? { available_from_minute: parseClock(r.from) } : {}),
            ...(r.to?.trim() ? { available_to_minute: parseClock(r.to) } : {}),
          },
        });
        /*
         * What the dish is (0096), when the file says: role, time, type,
         * drink and tags, as the menu prompt asks for them. Kept to the same
         * lists Gemini answers from and marked as read, so the nightly pass
         * (menuUnderstand.ts) leaves them; without a role and a time we
         * know, the dish is left for Gemini to read.
         */
        const asked = [r.role, r.time, r.type, r.drink, r.tags].some((x) => x?.trim());
        const labels = asked
          ? dishLabels({
              role: r.role?.trim().toLowerCase(),
              time: r.time?.trim().toLowerCase(),
              type: r.type?.trim().toLowerCase(),
              drink: r.drink?.trim().toLowerCase(),
              tags: (r.tags ?? "").split(/[;|]/).map((t) => t.trim().toLowerCase()).filter(Boolean),
            })
          : null;
        if (labels) {
          Object.assign(pending[pending.length - 1].values, {
            ...labels,
            understood_hash: await understoodHash({ name: r.name, notes: r.notes || null, category }),
            understood_at: new Date().toISOString(),
          });
        } else if (asked) {
          log.push(`Row ${i + 2} (${r.name}): role "${r.role ?? ""}" or time "${r.time ?? ""}" is not one we know, so Gemini will read this dish instead.`);
        }

        const last = pending[pending.length - 1].values;
        if (last.available_days === null || last.available_from_minute === null || last.available_to_minute === null) {
          log.push(
            `Row ${i + 2} (${r.name}): could not read days "${r.days ?? ""}" or times "${r.from ?? ""}"-"${r.to ?? ""}". ` +
              `Use days like Mon-Thu, Fri;Sat, weekdays, weekends, and times like 16:00.`
          );
          pending.pop();
          continue;
        }
      }

      if (dryRun) {
        setStaged({ rows: pending, log });
        setReport(log);
        setBusy(false);
        return;
      }

      /*
       * Re-importing a menu updates it. It used to insert blindly, so a second
       * CSV that repeated rows already on file added them again: Casa1715's
       * drinks list went in at 18:16 and again at 18:30 inside a file that had
       * gained the food, and the venue ended up with 446 drinks where it sells
       * 223. Nothing complained, because two rows with the same name are
       * perfectly legal.
       *
       * Matching on venue and name, case-insensitively, because that is what
       * a person means by "the same dish". A price that has changed is the
       * normal reason to re-import, so an existing row is updated rather than
       * skipped.
       */
      const venueIds = [...new Set(pending.map((p) => String(p.values.venue_id)))];
      const existing = new Map<string, string>();
      for (let at = 0; at < venueIds.length; at += 50) {
        const { data } = await supabase
          .from("menu_items")
          .select("id, venue_id, name, available_days, available_from_minute")
          .in("venue_id", venueIds.slice(at, at + 50));
        for (const row of data ?? []) {
          existing.set(
            itemKey(row.venue_id, row.name, row.available_days, row.available_from_minute),
            row.id
          );
        }
      }

      const fresh: typeof pending = [];
      const revised: { id: string; values: Record<string, unknown> }[] = [];
      /* A file that repeats a dish within itself must not fight itself. */
      const seen = new Set<string>();

      for (const item of pending) {
        /*
         * The same dish at a different price on different days is two rows,
         * not one row listed twice: the weekday and weekend pool passes share
         * a name. So the days and start time are part of what makes a row
         * "the same one".
         */
        const k = itemKey(
          item.values.venue_id,
          item.values.name,
          item.values.available_days,
          item.values.available_from_minute
        );
        if (seen.has(k)) {
          log.push(`Row ${item.row} (${String(item.values.name)}): listed twice in this file, kept once`);
          continue;
        }
        seen.add(k);

        const id = existing.get(k);
        if (id) revised.push({ id, values: item.values });
        else fresh.push(item);
      }

      ok += await insertInChunks("menu_items", fresh, log);

      for (let at = 0; at < revised.length; at += 250) {
        const chunk = revised.slice(at, at + 250);
        const { error } = await supabase
          .from("menu_items")
          .upsert(chunk.map((c) => ({ id: c.id, ...c.values })), { onConflict: "id" });
        if (error) log.push(`Could not update ${chunk.length} existing rows: ${error.message}`);
        else updated += chunk.length;
      }
      if (ok || updated) {
        const priced = pending.filter((p) => Number(p.values.price_ghs) > 0).map((p) => String(p.values.venue_id));
        const problem = await priceKnown(supabase, priced);
        if (problem) log.push(`The dishes are in, but the place is still marked "price unknown": ${problem}`);
      }
    }

    if (mapped.size) {
      log.push("");
      log.push("Headings read as:");
      for (const [from, to] of mapped) log.push(`  ${from} → ${to}`);
    }
    log.unshift(`${ok && updated ? `Added ${ok} and updated ${updated} that were there already` : updated ? `Updated ${updated} that were there already` : ok ? `Added ${ok}` : "Nothing was saved"}, from ${rows.length} rows.`);
    // Done with this file: the preview and its Import button go, so it cannot be sent twice.
    setStaged(null);
    if (ok || updated) setRaw("");
    setReport(log);
    setBusy(false);
    router.refresh();
  }

  const columns = COLUMNS[mode];
  // Every column any line fills: a line that fills in a venue holds only what is new for it.
  const heads = staged ? [...new Set(staged.rows.flatMap((r) => Object.keys(r.values)))].filter((k) => k !== "venue_id") : [];

  return (
    <div className="max-w-[860px]">
      {onlyVenue ? null : (
        <div className="mb-5">
          <Seg
            label="What to import"
            options={MODES}
            current={mode}
            onPick={(m) => {
              setMode(m as Mode);
              setStaged(null);
              setReport([]);
            }}
          />
        </div>
      )}

      {mode === "menu_items" ? (
        <MenuReaderPanel
          venues={onlyVenue ? [onlyVenue] : venues}
          disabled={busy}
          onCsv={async (csv, notes) => {
            setRaw(csv);
            // Straight into the check, never straight into the catalogue; the reader's notes go first.
            await run(csv, true);
            setReport((r) => [...notes, ...r]);
          }}
        />
      ) : null}

      <div className={mode === "menu_items" ? "mt-5" : ""}>
        <div className="mb-2 flex flex-wrap items-center gap-2.5">
          <h2 className="adm-section-title">{mode === "menu_items" ? "Or a spreadsheet" : "The spreadsheet"}</h2>
          <label className="btn2 btnsm ml-auto cursor-pointer">
            <AdminIcon name="upload" size={15} /> Choose a CSV file
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              disabled={busy}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                const text = await f.text();
                setRaw(text);
                // Straight into the check, never straight into the catalogue.
                void run(text, true);
              }}
            />
          </label>
        </div>
        {/* Pasting is how most of these arrive. */}
        <textarea
          className="ta min-h-[110px] w-full font-mono !text-[12.5px]"
          aria-label="Rows to import"
          placeholder={`Or paste it here, with this first line:\n${columns.header}`}
          value={raw}
          disabled={busy}
          onChange={(e) => setRaw(e.target.value)}
        />
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <button type="button" className="btn btnsm" disabled={busy || !raw.trim()} onClick={() => void run(raw, true)}>
            {busy ? "Reading…" : "Check it"}
          </button>
          {raw.trim() ? (
            <button
              type="button"
              className="adm-quiet"
              onClick={() => {
                setRaw("");
                setStaged(null);
                setReport([]);
              }}
            >
              Clear
            </button>
          ) : null}
          <details className="adm-fold ml-auto">
            <summary>The columns</summary>
            <ul>
              <li>
                <code>{columns.header}</code>
              </li>
              {columns.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </details>
        </div>
      </div>

      {/*
        What it would write, before it writes it. The rows shown are the ones
        that passed every check, built by the code that does the inserting, so
        this cannot drift from what happens. Rows with problems are in the
        report below, with the reason and the line number.
      */}
      {staged ? (
        <div className="mt-6">
          <div className="mb-2.5 flex flex-wrap items-center gap-3">
            <h2 className="adm-section-title">
              {staged.rows.length ? `${staged.rows.length} ${staged.rows.length === 1 ? "row" : "rows"} ready` : "Nothing to import"}
            </h2>
            {staged.log.length ? <span className="badge b-stale">{staged.log.length} to look at</span> : null}
            {staged.rows.length ? (
              <button type="button" className="btn btnsm ml-auto" disabled={busy} onClick={() => void run(raw, false)}>
                {busy ? progress ?? "Importing…" : `Import ${staged.rows.length === 1 ? "it" : `all ${staged.rows.length}`}`}
              </button>
            ) : null}
          </div>
          {staged.rows.length ? (
            <TableBox>
              <div className="max-h-[420px] overflow-auto">
                <table className="tbl w-full">
                  <thead>
                    <tr>
                      <th>Line</th>
                      {heads.map((k) => (
                        <th key={k}>{k.replace(/_/g, " ")}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {staged.rows.slice(0, 200).map((r) => (
                      <tr key={r.row}>
                        <td className="tabular-nums text-mutedbrown">{r.row}</td>
                        {heads.map((k) => {
                          const val = r.values[k];
                          return (
                            <td key={k} className="whitespace-nowrap">
                              {val === null || val === undefined || val === "" ? <span className="text-mutedbrown">–</span> : String(val)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TableBox>
          ) : null}
          {staged.rows.length > 200 ? <p className="mt-2 text-[13px] text-mutedbrown">The first 200 of {staged.rows.length}.</p> : null}
          {mode === "menu_items" && staged.rows.length ? <p className="mt-2 text-[13px] text-mutedbrown">A dish already on the menu has its price updated. It is never added twice.</p> : null}
        </div>
      ) : null}

      {report.length ? (
        <div className="mt-4 max-h-[320px] overflow-y-auto rounded-xl bg-[var(--a-sunken)] p-4 text-[13.5px] leading-relaxed" role="status">
          {report.map((line, i) => (
            <div key={i}>{line || "\u00a0"}</div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** "85", "GHS 85.00", "₵1,200": the one price in a box, or null when there isn't one ("85-120", "market price"). */
function readPrice(raw: string | undefined): number | null {
  const bare = (raw ?? "").replace(/ghs|gh₵|gh¢|₵|¢|cedis?|\s/gi, "").replace(/,(?=\d{3}(\D|$))/g, "");
  return /^\d+(\.\d+)?$/.test(bare) ? Number(bare) : null;
}

/** The hash menuUnderstand.ts keeps of what it read, worked out the same way in the browser. */
async function understoodHash(r: { name: string; notes: string | null; category: string }): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(understoodKey(r)));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);
}

/** "yes", "y", "true", "1" → true; "no", "n", "false", "0" → false; anything else, unknown. */
function yesNo(raw: string | undefined): boolean | null {
  const v = (raw ?? "").trim().toLowerCase();
  if (["yes", "y", "true", "1", "alcoholic"].includes(v)) return true;
  if (["no", "n", "false", "0", "non-alcoholic", "none"].includes(v)) return false;
  return null;
}
