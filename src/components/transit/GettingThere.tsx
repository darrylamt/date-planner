"use client";

import { useEffect, useState } from "react";
import { PriceRow } from "@/components/site/Price";
import {
  OFFICIAL_FARES_FROM,
  directionsLink,
  fareText,
  officialFareRange,
  uberLink,
  type CarRental,
  type TrotroStation,
  type VenueAccess,
} from "@/lib/transit";

export interface PlaceOption {
  id: string;
  name: string;
  area: string | null;
  lat: number | null;
  lng: number | null;
}

/* The API's answer, as the page reads it. */
interface ApiStop {
  id: string;
  name: string;
  label: string;
  lat: number;
  lng: number;
}
interface ApiLine {
  id: string;
  name: string;
  headsign: string | null;
  headwayMins: number | null;
  status: "unchecked" | "confirmed";
  source: "map_2019" | "manual";
  calledAs: string | null;
  fareMin: number | null;
  fareMax: number | null;
  notes: string | null;
  checkedOn: string | null;
}
type ApiStep =
  | { kind: "walk"; toLabel: string; minutes: number; meters: number }
  | { kind: "ride"; line: ApiLine; board: ApiStop; alight: ApiStop; stopsBetween: number; minutes: number; waitMinutes: number }
  | { kind: "taxi"; fromLabel: string; toLabel: string; minutes: number; costGhs: number; reason: string };
interface ApiOption {
  kind: "trotro" | "trotro+taxi" | "taxi" | "walk";
  steps: ApiStep[];
  minutes: number;
  trotroFareMin: number | null;
  trotroFareMax: number | null;
  taxiGhs: number;
  unchecked: boolean;
}

type Origin =
  | { kind: "none" }
  | { kind: "here"; lat: number; lng: number }
  | { kind: "station"; id: string }
  | { kind: "venue"; id: string };

const pin = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/**
 * One screen: where you are going, and how to get there. Where the app's
 * "Getting there" was tried out; the admin still opens it (Getting around) to
 * read the directions written for a place the way a visitor would.
 */
export function GettingThere({
  notReady,
  places,
  stations,
  access,
  rentals,
  initialVenue,
}: {
  notReady: boolean;
  places: PlaceOption[];
  stations: TrotroStation[];
  access: VenueAccess[];
  rentals: CarRental[];
  initialVenue: string | null;
}) {
  const [venueId, setVenueId] = useState<string>(
    initialVenue && places.some((p) => p.id === initialVenue) ? initialVenue : ""
  );
  const [copied, setCopied] = useState(false);

  const place = places.find((p) => p.id === venueId) ?? null;
  const how = access.find((a) => a.venue_id === venueId) ?? null;

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* the text is on screen either way */
    }
  }

  return (
    <div className="s-wrap s-there">
      <header className="s-top">
        <h1 className="s-h1">Getting there</h1>
        <p className="s-lede">What to tell a driver, which trotro to take, and where a taxi takes over.</p>
      </header>

      {notReady ? (
        <p className="s-say s-say-bad">
          The data for this page is not set up yet. Run migrations <b>0059</b> and <b>0060</b>, then <code>npm run transit:import</code> to load the route map.
        </p>
      ) : null}

      <div className="s-field">
        <label htmlFor="there-to">Where are you going?</label>
        <span className="s-select">
          <select id="there-to" className="s-input" value={venueId} onChange={(e) => setVenueId(e.target.value)}>
            <option value="">Choose a place…</option>
            {places.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {p.area ? ` · ${p.area}` : ""}
                {access.some((a) => a.venue_id === p.id && a.landmark) ? "  ✓" : ""}
              </option>
            ))}
          </select>
        </span>
        <p className="s-note">✓ means we have written directions for it.</p>
      </div>

      {place ? (
        <>
          <section>
            <h2 className="s-h2">By taxi, Bolt or Uber</h2>
            {how?.landmark ? (
              <div className="s-momo">
                <div>
                  <p className="s-note">Tell the driver</p>
                  <p className="s-h3">{how.landmark}</p>
                </div>
                <button type="button" className="s-btn s-btn-sm" onClick={() => copy(how.landmark!)}>
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            ) : (
              <p className="s-soft">
                We have not written down a landmark for {place.name} yet. Drivers here go by landmarks rather than addresses, so ask the venue for the nearest one if the map pin is not enough.
              </p>
            )}
            <div className="s-acts">
              {place.lat != null && place.lng != null ? (
                <a className="s-btn s-btn-sm" href={uberLink(place.name, place.lat, place.lng)} target="_blank" rel="noreferrer">
                  Open in Uber
                </a>
              ) : null}
              <a className="s-btn s-btn-sm s-btn-line" href={directionsLink(place.name, place.lat, place.lng)} target="_blank" rel="noreferrer">
                Google Maps
              </a>
            </div>
          </section>

          <section>
            <h2 className="s-h2">By trotro</h2>
            {place.lat == null ? (
              <p className="s-soft">
                {place.name} has no map pin yet, so we cannot work out a trotro to it. A taxi or ride app with the landmark above is the way.
              </p>
            ) : (
              <TrotroPlanner place={place} places={places} stations={stations} how={how} />
            )}
            <TrotroGuide />
          </section>
        </>
      ) : null}

      <section>
        <h2 className="s-h2">Hire a car</h2>
        {rentals.length === 0 ? (
          <p className="s-soft">No rental companies listed yet.</p>
        ) : (
          <ul className="s-ruled">
            {rentals.map((r) => {
              const wa = r.whatsapp_phone?.replace(/\D/g, "");
              const rate = fareText(r.day_rate_min_ghs, r.day_rate_max_ghs);
              return (
                <li key={r.id}>
                  <PriceRow fig={rate ? <span className="s-fig">{rate} a day</span> : undefined}>
                    <strong>{r.name}</strong>
                  </PriceRow>
                  <p className="s-soft">{[r.with_driver && "With a driver", r.self_drive && "Self-drive", r.areas_served].filter(Boolean).join(" · ")}</p>
                  {r.notes ? <p>{r.notes}</p> : null}
                  <p className={r.checked_on ? "s-note" : "s-note s-hot"}>{r.checked_on ? `Checked ${r.checked_on}` : "Not checked yet"}</p>
                  <div className="s-acts">
                    {wa ? (
                      <a className="s-btn s-btn-sm" href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer">
                        WhatsApp
                      </a>
                    ) : null}
                    {r.phone ? (
                      <a className="s-btn s-btn-sm s-btn-line" href={`tel:${r.phone.replace(/[^\d+]/g, "")}`}>
                        Call
                      </a>
                    ) : null}
                    {r.website ? (
                      <a className="s-btn s-btn-sm s-btn-line" href={r.website} target="_blank" rel="noreferrer">
                        Website
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Required by the map's licence, and fair: this part is their work. */}
      <p className="s-note">
        Trotro routes from the 2019 Accra route map by OpenStreetMap Ghana and Digital Transport for Africa. Map data ©{" "}
        <a className="s-link" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap contributors
        </a>
        , available under the{" "}
        <a className="s-link" href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">
          Open Database Licence
        </a>
        . Our corrected version of that data is{" "}
        <a className="s-link" href="/api/transit/data">
          free to download
        </a>{" "}
        under the same licence. Times are estimates; a route’s fare is shown only where somebody has checked it.
      </p>
    </div>
  );
}

function TrotroPlanner({
  place,
  places,
  stations,
  how,
}: {
  place: PlaceOption;
  places: PlaceOption[];
  stations: TrotroStation[];
  how: VenueAccess | null;
}) {
  const [origin, setOrigin] = useState<Origin>({ kind: "none" });
  const [options, setOptions] = useState<ApiOption[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A new destination is a new question.
  useEffect(() => {
    setOptions(null);
    setError(null);
  }, [place.id]);

  useEffect(() => {
    if (origin.kind === "none") return;
    let active = true;
    const from =
      origin.kind === "here"
        ? { lat: origin.lat, lng: origin.lng, label: "Where you are" }
        : origin.kind === "station"
          ? { stationId: origin.id }
          : { venueId: origin.id };
    setBusy(true);
    setError(null);
    fetch("/api/transit/plan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: { venueId: place.id } }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.error ?? "Could not work that out.");
          setOptions(null);
        } else setOptions(data.options as ApiOption[]);
      })
      .catch(() => active && setError("Could not reach the route planner."))
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, [origin, place.id]);

  function useHere() {
    if (!navigator.geolocation) return setError("This browser cannot share your location.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => setOrigin({ kind: "here", lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {
        setBusy(false);
        setError("Location is off. Choose a station or a place instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const pinnedStations = stations.filter((s) => s.lat != null && s.lng != null);
  const originValue =
    origin.kind === "station" ? `s:${origin.id}` : origin.kind === "venue" ? `v:${origin.id}` : origin.kind === "here" ? "here" : "";

  return (
    <>
      <div className="s-field">
        <label htmlFor="there-from">Where are you starting from?</label>
        <button type="button" className="s-btn s-btn-line" onClick={useHere} disabled={busy}>
          Where I am now
        </button>
        <span className="s-select">
          <select
            id="there-from"
            className="s-input"
            value={originValue === "here" ? "" : originValue}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              setOrigin(v.startsWith("s:") ? { kind: "station", id: v.slice(2) } : { kind: "venue", id: v.slice(2) });
            }}
          >
            <option value="">Or a station or a place…</option>
            {pinnedStations.length ? (
              <optgroup label="Stations">
                {pinnedStations.map((s) => (
                  <option key={s.id} value={`s:${s.id}`}>
                    {s.name}
                  </option>
                ))}
              </optgroup>
            ) : null}
            <optgroup label="Places">
              {places
                .filter((p) => p.id !== place.id && p.lat != null)
                .map((p) => (
                  <option key={p.id} value={`v:${p.id}`}>
                    {p.name}
                    {p.area ? ` · ${p.area}` : ""}
                  </option>
                ))}
            </optgroup>
          </select>
        </span>
        {origin.kind === "here" ? <p className="s-note">Starting from where you are.</p> : null}
      </div>

      {busy ? (
        <p role="status" className="s-soft">
          Working out the way…
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="s-say s-say-bad">
          {error}
        </p>
      ) : null}

      {options && !busy ? options.map((o, i) => <OptionCard key={i} option={o} how={how} placeName={place.name} />) : null}
    </>
  );
}

function OptionCard({ option, how, placeName }: { option: ApiOption; how: VenueAccess | null; placeName: string }) {
  const title =
    option.kind === "walk"
      ? "Walk it"
      : option.kind === "taxi"
        ? "Taxi the whole way"
        : option.kind === "trotro+taxi"
          ? "Trotro, then a taxi"
          : option.steps.filter((s) => s.kind === "ride").length > 1
            ? "Two trotros"
            : "One trotro";
  const fare = fareText(option.trotroFareMin, option.trotroFareMax);
  const cost = [
    /*
     * The official range where nobody has checked this route's fare: a real
     * bound on what it can cost, rather than a guess at which step it is.
     */
    option.kind !== "taxi" && option.kind !== "walk"
      ? fare
        ? `trotro ${fare}`
        : `trotro fare not checked, official fares ${officialFareRange()} a ride`
      : null,
    option.taxiGhs ? `taxi about GHS ${option.taxiGhs}` : null,
  ]
    .filter(Boolean)
    .join(" + ");
  const lastIsWalk = option.steps[option.steps.length - 1]?.kind === "walk";

  return (
    <div className="s-bill s-way">
      <PriceRow fig={<span className="s-fig">about {option.minutes} min</span>}>
        <span className="s-h3">{title}</span>
      </PriceRow>
      {cost ? <p>{cost}</p> : null}
      {option.unchecked ? <p className="s-hot">From the 2019 route map, not checked by us yet. Ask the mate before you board.</p> : null}

      <ol className="s-steps">
        {option.steps.map((s, i) => (
          <li key={i}>
            <div>
              {s.kind === "walk" ? (
                <>
                  Walk about {s.minutes} min to <b>{s.toLabel}</b>
                  {s.meters ? ` (${s.meters} m)` : null}.
                  {i === option.steps.length - 1 && how?.walk_directions ? <p>{how.walk_directions}</p> : null}
                </>
              ) : s.kind === "taxi" ? (
                <>
                  Taxi or Bolt from <b>{s.fromLabel}</b> to <b>{s.toLabel}</b>, about GHS {s.costGhs}, {s.minutes} min.
                  <p>
                    {s.reason === "the whole way"
                      ? "The simplest way, and after dark the safest."
                      : `Trotros do not ${s.reason.startsWith("trotros do not go") ? "go the last stretch" : "run near the start"}.`}
                    {s.toLabel === placeName && how?.landmark ? ` Tell the driver: ${how.landmark}.` : ""}
                  </p>
                </>
              ) : (
                <>
                  At{" "}
                  <a href={pin(s.board.lat, s.board.lng)} target="_blank" rel="noreferrer">
                    {s.board.label}
                  </a>
                  , take the <b>{s.line.name}</b> trotro
                  {s.line.headsign ? <> towards {s.line.headsign}</> : null}
                  {s.line.calledAs ? (
                    <>
                      . The mate calls <i>“{s.line.calledAs}”</i>
                    </>
                  ) : null}
                  . Get off at{" "}
                  <a href={pin(s.alight.lat, s.alight.lng)} target="_blank" rel="noreferrer">
                    {s.alight.label}
                  </a>
                  {s.stopsBetween > 0 ? `, ${s.stopsBetween} ${s.stopsBetween === 1 ? "stop" : "stops"} on` : null}
                  {lastIsWalk && i === option.steps.length - 2 && how?.drop_point ? `. Tell the mate: ${how.drop_point}` : null}.
                  <p>
                    {[`About ${s.minutes} min on board`, s.line.headwayMins ? `one every ${s.line.headwayMins} min or so` : null, fareText(s.line.fareMin, s.line.fareMax), s.line.status === "confirmed" && s.line.checkedOn ? `checked ${s.line.checkedOn}` : null]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {s.line.notes ? <p>{s.line.notes}</p> : null}
                </>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * The part that does not go out of date.
 *
 * Routes change and fares follow fuel prices, but how a trotro works has been
 * the same for decades, and it is what nobody explains to a newcomer.
 */
function TrotroGuide() {
  return (
    <details className="s-fold">
      <summary>First time on a trotro?</summary>
      <ul className="s-ruled">
        <li>A trotro is a shared minibus, the cheapest way round Accra. Each runs a fixed route and stops anywhere along the way.</li>
        <li>
          At a station they fill up and then leave. The <b>mate</b>, the conductor by the door, calls out where it is going. Listen for your stop, or ask: “Are you going to…?”
        </li>
        <li>On the road, stand at the roadside and wave one down.</li>
        <li>Pay the mate during the ride. Carry small notes and coins; change sometimes comes a stop or two later.</li>
        <li>
          To get off, say <b>“Bus stop”</b> clearly, a little before your stop.
        </li>
        <li>Keep your phone and bag close in busy stations. After dark, a taxi or ride app is the safer choice.</li>
        <li>
          Official trotro fares run from {officialFareRange()} a ride, set by the transport unions from {OFFICIAL_FARES_FROM}. Each route has a fixed step; short hops in town are the lowest. If the mate asks for more, it is fine to ask what the fare is.
        </li>
        <li>Fares move with fuel prices, so a route’s fare is shown with the date somebody last checked it.</li>
      </ul>
    </details>
  );
}
