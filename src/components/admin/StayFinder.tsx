"use client";

import { useState } from "react";
import { STAY_KINDS } from "@/lib/stays";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { TableBox } from "./TableControls";
import { Bar, Empty } from "./ui";

export interface FinderDestination {
  slug: string;
  name: string;
  region: string;
}

interface Found {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  types: string[];
  rating: number | null;
  ratingCount: number | null;
  phone: string | null;
  website: string | null;
  googleMapsUri: string | null;
  addressParts: string[];
  localities: string[];
  km: number;
  kind: string;
  /** The stay's id when we already hold it. */
  have: string | null;
}

const kindLabel = (id: string) => STAY_KINDS.find((k) => k.id === id)?.label ?? "Stay";
/** A Ghanaian number as wa.me wants it: +233 24 … or 024 … becomes 23324…. */
const waNumber = (n: string) => {
  const d = n.replace(/\D/g, "");
  return d.startsWith("0") ? `233${d.slice(1)}` : d;
};

/**
 * Every place to stay Google lists near a destination (0099, 0101), so a town
 * is gone through in one sitting. Tick the ones worth having and add them:
 * where they are and how to reach them comes along, and each then needs its
 * rooms, prices and pictures.
 */
export function StayFinder({ destinations, initial }: { destinations: FinderDestination[]; initial: string }) {
  const [dest, setDest] = useState(destinations.some((d) => d.slug === initial) ? initial : (destinations[0]?.slug ?? ""));
  const [found, setFound] = useState<Found[] | null>(null);
  const [reach, setReach] = useState<number | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ id: string; name: string }[]>([]);
  const place = destinations.find((d) => d.slug === dest);
  const fresh = found?.filter((r) => !r.have) ?? [];

  async function post(body: unknown) {
    const res = await fetch("/api/admin/stays", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error ?? "That didn't work. Try again.");
    return json;
  }

  async function find() {
    setBusy(true);
    setError(null);
    setAdded([]);
    try {
      const json = await post({ action: "find", destination: dest });
      const rows = json.results as Found[];
      setFound(rows);
      setReach(json.reachKm as number);
      // The well-reviewed ones we don't have yet, ticked to start with.
      setPicked(new Set(rows.filter((r) => !r.have && (r.ratingCount ?? 0) >= 5).map((r) => r.id)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function addPicked() {
    if (!found) return;
    setBusy(true);
    setError(null);
    try {
      const json = await post({ action: "import", destination: dest, places: found.filter((r) => picked.has(r.id) && !r.have) });
      const made = json.added as { id: string; name: string }[];
      setAdded(made);
      if ((json.failures as string[]).length) setError((json.failures as string[]).join(" · "));
      const ids = new Map(made.map((m) => [m.name, m.id]));
      setFound(found.map((r) => (ids.has(r.name) ? { ...r, have: ids.get(r.name)! } : r)));
      setPicked(new Set());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ask = (r: Found) =>
    `https://wa.me/${waNumber(r.phone!)}?text=${encodeURIComponent(
      `Hello ${r.name}, this is Duro!, the trip planner. We'd like to list you for people planning trips to ${place?.name ?? "your area"}. What are your room types and nightly rates, and how many does each sleep? Is breakfast included?`
    )}`;
  const tick = (id: string, on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <>
      <Bar>
        <select aria-label="Near" className="min-w-0 max-w-full" value={dest} onChange={(e) => (setDest(e.target.value), setFound(null), setAdded([]), setError(null))}>
          {destinations.map((d) => (
            <option key={d.slug} value={d.slug}>
              Near {d.name}
            </option>
          ))}
        </select>
        <button type="button" className="btn btnsm" disabled={busy || !dest} onClick={() => void find()}>
          {busy && !found ? "Looking…" : "Find stays"}
        </button>
      </Bar>

      {error ? (
        <p className="mb-4 text-[14px] font-semibold text-staletext" role="alert">
          {error}
        </p>
      ) : null}

      {added.length ? (
        <div className="adm-card mb-4" role="status">
          <p className="text-[14px]">
            <b>{added.length} added.</b> Next, {added.length === 1 ? "its" : "their"} rooms, prices and pictures:
          </p>
          <div className="adm-pills mt-2.5">
            {added.map((a) => (
              <AdminLink key={a.id} href={`/admin/stays/${a.id}`} className="adm-pill">
                {a.name}
              </AdminLink>
            ))}
          </div>
        </div>
      ) : null}

      {!found ? null : !found.length ? (
        <Empty icon="search">Google lists nowhere to stay near {place?.name}.</Empty>
      ) : (
        <>
          <Bar
            end={
              <>
                <button type="button" className="adm-quiet" onClick={() => setPicked(picked.size ? new Set() : new Set(fresh.map((r) => r.id)))}>
                  {picked.size ? "Untick all" : "Tick all the new ones"}
                </button>
                <button type="button" className="btn btnsm" disabled={busy || !picked.size} onClick={() => void addPicked()}>
                  {busy ? "Adding…" : picked.size ? `Add ${picked.size}` : "Add"}
                </button>
              </>
            }
          >
            <span className="text-[14px] text-mutedbrown">
              {found.length} within {reach} km, {fresh.length} of them new
            </span>
          </Bar>
          <TableBox>
            <table className="tbl w-full">
              <thead>
                <tr>
                  <th className="w-[44px]">
                    <span className="sr-only">Add</span>
                  </th>
                  <th>Stay</th>
                  <th className="hidden md:table-cell">Rated</th>
                  <th className="hidden md:table-cell">Away</th>
                  <th className="hidden md:table-cell">Reach it</th>
                </tr>
              </thead>
              <tbody>
                {found.map((r) => {
                  const rated = r.rating ? `${r.rating.toFixed(1)} (${r.ratingCount ?? 0})` : null;
                  const links = (
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      {r.phone ? <a href={`tel:${r.phone.replace(/\s/g, "")}`}>{r.phone}</a> : <span className="text-staletext">No phone</span>}
                      {r.phone ? (
                        <a href={ask(r)} target="_blank" rel="noreferrer" className="font-semibold text-flame">
                          Ask for prices
                        </a>
                      ) : null}
                      {r.website ? (
                        <a href={r.website} target="_blank" rel="noreferrer" className="font-semibold text-flame">
                          Website
                        </a>
                      ) : null}
                      {r.googleMapsUri ? (
                        <a href={r.googleMapsUri} target="_blank" rel="noreferrer" className="font-semibold text-flame">
                          Map
                        </a>
                      ) : null}
                    </span>
                  );
                  return (
                    <tr key={r.id} className={r.have ? "adm-dim" : ""}>
                      <td>
                        {r.have ? (
                          <AdminIcon name="check" size={16} />
                        ) : (
                          <input type="checkbox" className="h-[17px] w-[17px]" aria-label={`Add ${r.name}`} checked={picked.has(r.id)} onChange={(e) => tick(r.id, e.target.checked)} />
                        )}
                      </td>
                      <td>
                        {r.have ? (
                          <AdminLink href={`/admin/stays/${r.have}`} className="font-semibold underline-offset-2 hover:underline">
                            {r.name}
                          </AdminLink>
                        ) : (
                          <span className="font-semibold">{r.name}</span>
                        )}
                        <div className="text-[12.5px] text-mutedbrown">
                          {[r.have ? "Already here" : null, kindLabel(r.kind), r.address].filter(Boolean).join(" · ")}
                          <span className="md:hidden"> · {[rated, `${r.km} km`].filter(Boolean).join(" · ")}</span>
                        </div>
                        <div className="mt-1 text-[13px] md:hidden">{links}</div>
                      </td>
                      <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{rated ?? <span className="text-mutedbrown">–</span>}</td>
                      <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{r.km} km</td>
                      <td className="hidden text-[13px] md:table-cell">{links}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableBox>
        </>
      )}
    </>
  );
}
