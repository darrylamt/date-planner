import { Pic } from "@/components/site/Pic";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { storeLink } from "@/lib/links";
import type { GuestPlan, GuestStop } from "@/lib/sharedPlan";
import { clock } from "@/lib/sky";
import { PlanOpened, PlanYourOwn, StillSecret, TimeToGo } from "./PlanLive";
import { PlanRsvp } from "./PlanRsvp";

/**
 * A plan somebody was sent (rebuilt 28 Dec 2026).
 *
 * An invitation: what it is and when, what the sender wrote, and "Are you
 * in?" before anything else. Then the outing hour by hour, each stop in the sky
 * of its own hour, running into the next, ending at night. It used to be one
 * dark page for every occasion, with hearts drifting up it and a clock counting
 * seconds, and the photo a stop often doesn't have left an empty box.
 *
 * It is the guest's copy (lib/sharedPlan.ts): no price anywhere.
 */
export function SharedPlan({ plan, slug, now }: { plan: GuestPlan; slug: string; now: number }) {
  const { card, stops } = plan;
  const due = Math.min(...stops.map((st) => st.revealAt ?? Infinity));
  return (
    <Site
      frame="quiet"
      action={
        <PlanYourOwn slug={slug} className="s-btn s-btn-sm">
          Plan your own
        </PlanYourOwn>
      }
    >
      <PlanOpened slug={slug} server={now} revealAt={Number.isFinite(due) ? due : null} festive={card.festive && plan.open} />
      <div className="s-wrap">
        <section className={`s-invite s-sky s-sky-${plan.sky}`}>
          <div className="s-invite-say">
            <div>
              <h1 className={`s-h1 ${card.title.split(" ").some((w) => w.length > 10) ? "s-invite-long" : ""}`}>{card.title}</h1>
              <p className="s-h3 s-invite-when">
                {plan.date}, <span className="s-now">{plan.from}</span>
              </p>
              <p className="s-chips">
                {plan.startsAt != null && plan.endsAt != null ? <TimeToGo server={now} startsAt={plan.startsAt} endsAt={plan.endsAt} /> : null}
                {plan.where ? <span>{plan.where}</span> : null}
              </p>
            </div>
            {plan.note ? (
              <blockquote>
                <span className="s-vh">A note for you: </span>“{plan.note}”
              </blockquote>
            ) : (
              <p>{card.invitation}</p>
            )}
          </div>
          {/* An invitation is answered: one tap, and the planner's phone is told (0107). */}
          {plan.open ? <PlanRsvp slug={slug} day={plan.weekday} /> : null}
        </section>

        <div className="s-day-long s-invite-day">
          <ol aria-label="The plan">
            {stops.map((st, i) => (
              <Leg key={st.key} st={st} now={now} first={i === 0} />
            ))}
          </ol>
          <section className="s-leg-sum s-invite-end">
            <h2 className="s-h2">{card.closing}</h2>
            <p>Want one like it? Say who’s going, the day and the budget. Duro! picks the places, what to order and the rides.</p>
            <StoreBadge href={storeLink("shared_plan")} page="shared_plan" slug={slug} qr />
          </section>
        </div>
      </div>
    </Site>
  );
}

function Leg({ st, now, first }: { st: GuestStop; now: number; first: boolean }) {
  const { at, half } = clock(st.time);
  const secret = st.key.startsWith("hidden-");
  return (
    <li className={`s-leg s-leg-stop s-sky s-sky-${st.sky} ${st.image ? "" : "s-leg-bare"}`}>
      <p className="s-leg-when">
        <span className="s-poster s-clock">
          {at}
          <small>{half}</small>
        </span>
        {st.what ? <span>{st.what}</span> : null}
      </p>
      {st.image ? (
        <figure className={st.poster ? "s-leg-poster" : undefined}>
          {st.poster ? (
            // Whole, in its own shape: a flyer cropped to a landscape loses the date it was made to say.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={st.image} alt={`Flyer for ${st.name}`} loading={first ? "eager" : "lazy"} decoding="async" />
          ) : (
            <Pic src={st.image} alt={st.name} sizes="(min-width: 1000px) 380px, 90vw" priority={first} />
          )}
        </figure>
      ) : null}
      <div className="s-leg-say">
        <h2 className="s-h2">{st.name}</h2>
        {st.at ? <p className="s-leg-at">{st.at}</p> : null}
        {st.audience ? <p className="s-leg-only">{st.audience}</p> : null}
        {secret ? <StillSecret server={now} revealAt={st.revealAt} /> : null}
        {st.say ? <p>{st.say}</p> : null}
        {st.order.length ? (
          <ul className="s-order" aria-label="What’s on the plan">
            {st.order.map((o) => (
              <li key={o.item}>
                {o.qty > 1 ? `${o.qty} × ` : ""}
                {o.item}
              </li>
            ))}
          </ul>
        ) : null}
        {st.on.map((line) => (
          <p key={line} className="s-leg-only">
            {line}
          </p>
        ))}
        {st.host ? (
          <p className="s-host">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {st.host.logo ? <img src={st.host.logo} alt="" width={30} height={30} loading="lazy" /> : null}
            <span>Hosted by {st.host.name}</span>
          </p>
        ) : null}
        {st.directions || st.instagram ? (
          <p className="s-ways">
            {st.directions ? (
              <a href={st.directions} target="_blank" rel="noopener noreferrer" className="s-link">
                Directions<span className="s-vh"> to {st.name}</span>
              </a>
            ) : null}
            {st.instagram ? (
              <a href={st.instagram} target="_blank" rel="noopener noreferrer" className="s-link">
                Instagram<span className="s-vh"> of {st.name}</span>
              </a>
            ) : null}
          </p>
        ) : null}
      </div>
      {st.ride ? (
        <p className="s-leg-ride">{st.ride.steps ? "Then next door, on foot" : `Then ${st.ride.mins} minutes by car${st.ride.to ? ` to ${st.ride.to}` : ""}`}</p>
      ) : null}
    </li>
  );
}
