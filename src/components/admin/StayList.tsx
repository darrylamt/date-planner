"use client";

import { fold } from "@/lib/fold";
import { AdminIcon } from "./AdminIcon";
import { AdminLink } from "./AdminLink";
import { Pills, useParam } from "./Pills";
import { LinkRow, Pager, SearchBox, TableBox, usePagedRows } from "./TableControls";
import { dateLabel } from "./dates";
import { Bar, Empty } from "./ui";

export interface StayLine {
  id: string;
  name: string;
  kind: string;
  town: string | null;
  region: string | null;
  rooms: number;
  /** The cheapest and dearest night, or null when nobody has asked yet. */
  night: [number, number] | null;
  checked: string | null;
  picture: boolean;
  closed: boolean;
}

const FILTERS: { id: string; label: string; test: (s: StayLine) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "price", label: "No price", test: (s) => !s.closed && !s.night },
  { id: "picture", label: "No picture", test: (s) => !s.closed && !s.picture },
  { id: "closed", label: "Closed", test: (s) => s.closed },
];

const cedis = (n: number) => n.toLocaleString("en-GB");
const nightly = (s: StayLine) => (!s.night ? null : `GHS\u00a0${cedis(s.night[0])}${s.night[1] === s.night[0] ? "" : ` to ${cedis(s.night[1])}`}`);

function Tags({ s }: { s: StayLine }) {
  return (
    <>
      {s.closed ? <span className="badge b-off">Closed</span> : null}
      {!s.closed && !s.night ? <span className="badge b-stale">No price</span> : null}
      {!s.closed && !s.picture ? <span className="badge b-stale">No picture</span> : null}
    </>
  );
}

/** Places to stay (0099), and what each one still needs. */
export function StayList({ stays }: { stays: StayLine[] }) {
  const [picked, pick] = useParam("show", "all");
  const [region, setRegion] = useParam("region", "");
  const filter = FILTERS.find((f) => f.id === picked) ?? FILTERS[0];
  const here = region ? stays.filter((s) => s.region === region) : stays;
  const list = usePagedRows(here.filter(filter.test), (s, needle) => fold(`${s.name} ${s.town ?? ""} ${s.region ?? ""} ${s.kind}`).includes(needle));
  const regions = [...new Set(stays.map((s) => s.region).filter(Boolean) as string[])].sort();
  return (
    <>
      <Bar
        end={
          <AdminLink href="/admin/stays/new" className="btn btnsm">
            <AdminIcon name="plus" size={15} /> Add a stay
          </AdminLink>
        }
      >
        <SearchBox value={list.query} onChange={list.setQuery} placeholder="Stay, town or region" />
        <select
          aria-label="Region"
          value={region}
          onChange={(e) => {
            setRegion(e.target.value);
            list.goTo(0);
          }}
        >
          <option value="">Every region</option>
          {regions.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <Pills
          options={FILTERS.map((f) => ({ id: f.id, label: f.label, n: here.filter(f.test).length }))}
          current={filter.id}
          onPick={(id) => {
            pick(id);
            list.goTo(0);
          }}
        />
      </Bar>
      {list.total ? (
        <TableBox>
          <table className="tbl w-full">
            <thead>
              <tr>
                <th>Stay</th>
                <th className="hidden md:table-cell">Where</th>
                <th className="hidden md:table-cell">A night</th>
                <th className="hidden md:table-cell">Kinds of room</th>
                <th className="hidden md:table-cell">Prices checked</th>
                <th className="hidden sm:table-cell" />
              </tr>
            </thead>
            <tbody>
              {list.pageRows.map((s) => (
                <LinkRow key={s.id} href={`/admin/stays/${s.id}`} className={s.closed ? "adm-dim" : ""}>
                  <td>
                    <AdminLink href={`/admin/stays/${s.id}`} className="font-semibold">
                      {s.name}
                    </AdminLink>
                    <div className="text-[12.5px] text-mutedbrown">
                      {s.kind}
                      <span className="md:hidden">{[s.town ?? s.region, nightly(s)].filter(Boolean).map((x) => ` · ${x}`)}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5 empty:hidden sm:hidden">
                      <Tags s={s} />
                    </div>
                  </td>
                  <td className="hidden md:table-cell">
                    {s.town ?? <span className="text-mutedbrown">–</span>}
                    {s.region ? <div className="text-[12.5px] text-mutedbrown">{s.region}</div> : null}
                  </td>
                  <td className="hidden whitespace-nowrap tabular-nums md:table-cell">{nightly(s) ?? <span className="text-mutedbrown">–</span>}</td>
                  <td className="hidden tabular-nums md:table-cell">{s.rooms || <span className="text-mutedbrown">–</span>}</td>
                  <td className="hidden whitespace-nowrap md:table-cell">{s.checked ? dateLabel(s.checked) : <span className="text-mutedbrown">–</span>}</td>
                  <td className="hidden sm:table-cell">
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <Tags s={s} />
                    </div>
                  </td>
                </LinkRow>
              ))}
            </tbody>
          </table>
        </TableBox>
      ) : (
        <Empty icon={list.query ? "search" : "bed"}>{list.query ? `No stay here matches “${list.query}”.` : "None."}</Empty>
      )}
      <Pager {...list.pager} unit={list.total === 1 ? "stay" : "stays"} />
    </>
  );
}
