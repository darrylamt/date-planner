import Link from "next/link";
import { Logo } from "@/components/Logo";
import { ROOM_PEOPLE, ROOM_QUESTIONS, ROOMS_PER_PLAN, roomsLive } from "@/lib/rooms";

// Rebuilt hourly, so a seasonal logo (see Logo) arrives and leaves on its dates.
export const revalidate = 3600;

export const metadata = {
  title: "Terms, Duro",
  description: "The short version of what Duro promises and what it does not.",
};

const UPDATED = "27 December 2026";
const CONTACT = "support@duroplans.com";

/** Terms of use. Linked from the App Store listing and from Profile. */
export default function TermsPage() {
  // The group plan is described once it can be bought (ROOMS_LIVE, read when the site is built).
  const groupPlan = roomsLive();
  return (
    <main className="mx-auto w-full max-w-[720px] px-6 py-12">
      <Logo size={26} href="/" />

      <h1 className="mt-8 font-display text-[30px] font-bold">Terms of use</h1>
      <p className="mt-1 text-[14px] text-mutedbrown">Last updated {UPDATED}</p>

      <Section title="What Duro does">
        <p>
          It plans outings and trips in Ghana from places in our catalogue, and
          tells you what they should cost. A plan is a suggestion, not a booking.
        </p>
      </Section>

      <Section title="About the prices">
        <p>
          Prices come from menus and price lists we have recorded. Venues change
          them without telling us. Treat every total as a good estimate rather
          than a quote, and expect transport costs in particular to move.
        </p>
        <p>
          If you find a price is wrong, report it from the plan. That is how the
          catalogue stays honest.
        </p>
      </Section>

      <Section title="About the venues">
        <p>
          We only ever suggest real places, and we check them against Google for
          closures. We still get it wrong sometimes: a venue shuts on a Monday,
          moves, or stops doing the thing you went for. Ring ahead when it
          matters.
        </p>
      </Section>

      <Section title="Reservations">
        <p>
          Asking for a table sends a message to the venue on your behalf. The
          venue decides whether to honour it. We are not party to the booking
          and cannot guarantee it.
        </p>
      </Section>

      <Section title="Your account">
        <p>
          Keep your sign-in details to yourself. You can delete your account at
          any time from <strong>You</strong> in the app.
        </p>
      </Section>

      {/*
        The subscription section Apple's guideline 3.1.2 asks for.

        Its checklist is specific: the title, the length, the price, that
        payment is charged to the Apple ID at confirmation, that it renews
        unless auto-renew is turned off 24 hours before the period ends, and
        where to cancel. A terms page that a paywall links to and that never
        mentions the subscription is a fair question for a reviewer, and it was
        the reason this page was rejected before a human ever opened the app.
      */}
      <Section title="Duro Pro">
        <p>
          Planning an outing is free and stays free. The questionnaire, the
          plans it builds, saving and sharing them cost nothing and are not part
          of any subscription.
        </p>
        <p>
          <strong>Duro Pro</strong> is an auto-renewable subscription. It gives
          you more of the assistant, the chat that plans with you and answers
          questions about the catalogue, and as many trips and starred places as
          you like. It runs for <strong>one month</strong>, or for{" "}
          <strong>one year</strong> where that is offered, whichever you choose,
          and renews for the same length each time.
        </p>
        <p>
          {/*
            No figure here, deliberately.

            The App Store sets the price per region and it moves -- ours changed twice
            in a week. A number typed onto this page would be wrong for most of the
            world and stale for the rest, so the paywall shows the store&apos;s own price
            in your currency before you buy, and that is the price.
          */}
          The price is shown on the paywall in your own currency before you buy.
          We do not quote it here, because the App Store sets it per region and
          changes it.
        </p>
        <p>
          Pro includes 150 assistant messages a month, which is a fair-use limit
          rather than a charge: nobody is billed for going over it, the
          assistant simply waits until the month turns. Free accounts get five a
          month on the same terms.
        </p>
      </Section>

      {/* The same four facts guideline 3.1.2 asks of every subscription: what it is, how long, the price, what you get. */}
      {groupPlan ? (
        <Section title="The Duro group plan">
          <p>
            <strong>The Duro group plan</strong> is an auto-renewable
            subscription that one person takes out for their groups. It covers up
            to {ROOMS_PER_PLAN} groups of up to {ROOM_PEOPLE} people, and{" "}
            {ROOM_QUESTIONS} questions to Duro a month between them. Everybody else joins and takes part for free. It
            runs for <strong>one month</strong>, or for <strong>one year</strong> where that is offered, whichever you
            choose, and renews for the same length each time. The price is shown in your own currency before you buy.
          </p>
          <p>
            It is separate from Duro Pro: neither one includes the other. If it
            ends, its groups can still be read, and anybody in one can take over
            paying so that people can write again.
          </p>
        </Section>
      ) : null}

      <Section title="Billing, renewal and cancelling">
        <p>
          Payment is charged to your Apple ID, or to your Google Play account on
          Android, when you confirm the purchase. A subscription renews automatically unless auto-renew is turned off at
          least
          <strong> 24 hours before the end of the current period</strong>, and
          your account is charged for the renewal within the 24 hours before
          that period ends.
        </p>
        <p>
          You can manage a subscription or turn off auto-renew on an iPhone
          under <strong>Settings, your name, Subscriptions</strong>, and on
          Android in the Play Store app under your profile, then{" "}
          <strong>Payments &amp; subscriptions</strong>. There is a link straight
          to it in the app, on the screen that shows what you pay for.
        </p>
        <p>
          Cancelling stops the next charge. It does not refund the period you
          are already in, and what you paid for keeps working until that period
          ends.
        </p>
        <p>
          {/*
            Worth saying plainly. Deleting an account inside an app does not touch
            the subscription, which lives with Apple, and somebody who assumes it
            does will be charged again next month and be right to be annoyed.
          */}
          Refunds are handled by the store rather than by us: Apple through
          reportaproblem.apple.com, Google through the Play Store. Deleting your
          Duro account does not cancel a subscription bought in a store, because
          the store holds it and not us. Cancel it first, then delete the account.
        </p>
        {/* No link and no price: this page opens from the iPhone app, which may not send anybody to pay elsewhere. */}
        <p>
          If you subscribed on our website instead, Paystack takes the payment
          and the subscription renews in the same way. You cancel it from the page
          you subscribed on, signed in. Deleting your account cancels it too.
        </p>
      </Section>

      <Section title="Reports and content you submit">
        <p>
          Report things you believe to be true. Reports are read by a person
          before anything in the catalogue changes.
        </p>
      </Section>

      <Section title="Reviews and votes">
        <p>
          When you review a place or say whether you&apos;d go back, write about
          your own visit, honestly. Others see your first name and initial,
          never your email. There is no room on Duro for abuse, personal or
          tribal attacks, hate, sexual content, threats, made-up claims about a
          business, phone numbers, links or advertising: posts with these are
          held or removed, and accounts that keep posting them are closed.
        </p>
        <p>
          You can report any review, and block anyone so you never see their
          reviews again. Every report is read by a person, usually within a
          day. To raise anything about a review, write to the contact address
          below. Venues can report reviews of their place in the same way.
        </p>
      </Section>

      {/* What Agreement.tsx says before somebody starts or joins one, in full. Guideline 1.2: no tolerance, a filter, reporting, blocking, and a day to act. */}
      <Section title="Groups">
        <p>
          A group is a private conversation of up to {ROOM_PEOPLE} people who
          talk, vote and plan in one place. Anybody with its invite link can join, so send the
          link only to people you want there. Whoever runs the group can remove
          somebody, and the old link stops working when they do.
        </p>
        <p>
          There is no tolerance in groups for threats, hate, harassment, or
          sexual content about anyone under 18, nor for scams, spam, or passing on
          somebody&apos;s private details. What you send is your responsibility.
          Some words are refused before they are sent.
        </p>
        <p>
          Press and hold a message to report it, or tap a person in the
          group&apos;s details to block them. A message that two people report is
          hidden until we have looked at it. A person on our team reads every
          report within a day, takes down what breaks these rules, and removes or
          closes the account of whoever sent it.
        </p>
        <p>
          Writing @Duro asks an AI. Its answers are suggestions and it can be
          wrong, so ring a place ahead when it matters.
        </p>
      </Section>

      <Section title="Liability">
        <p>
          Duro is provided as is. We are not responsible for your experience at
          a venue, for money you spend there, or for getting between places
          safely.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </p>
      </Section>

      <p className="mt-10 text-[14px]">
        <Link href="/privacy" className="underline underline-offset-2">
          Privacy
        </Link>
      </p>
    </main>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mt-8">
      <h2 className="font-display text-[18px] font-bold">{title}</h2>
      <div className="mt-2 space-y-3 text-[15px] leading-relaxed text-cocoa">
        {children}
      </div>
    </section>
  );
}
