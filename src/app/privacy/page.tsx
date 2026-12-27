import Link from "next/link";
import { Logo } from "@/components/Logo";

// Rebuilt hourly, so a seasonal logo (see Logo) arrives and leaves on its dates.
export const revalidate = 3600;

export const metadata = {
  title: "Privacy, Duro",
  description: "What Duro collects, why, and how to get rid of it.",
};

const UPDATED = "27 December 2026";
const CONTACT = "support@duroplans.com";

/**
 * Privacy policy.
 *
 * Required: the App Store will not accept a submission without a reachable
 * privacy policy URL, and the same URL is what the app links to from Profile.
 *
 * Written to be read. A policy nobody can follow is not consent, and the list
 * below is short because the app genuinely collects very little.
 */
export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-[720px] px-6 py-12">
      <Logo size={26} href="/" />

      <h1 className="mt-8 font-display text-[30px] font-bold">Privacy</h1>
      <p className="mt-1 text-[14px] text-mutedbrown">Last updated {UPDATED}</p>

      {/*
        Rewritten 24 Sep 2026, because it had stopped being true.

        It said the answers you give while planning "stay on your device" --
        they are sent to our server and to Anthropic to write the plan. It
        listed an email and saved plans as everything an account holds, and
        left out conversations, the subscription, the profile and the photo. It
        said "no photos" beside a profile-picture upload. An inaccurate policy
        is a guideline 5.1.1(i) rejection and, more to the point, a promise
        made to people and not kept.
      */}
      <Section title="What we collect">
        <p>
          <strong>When you plan something:</strong> your answers (the occasion,
          budget, date, area, how many people, what you do not eat, and anything
          you tell us about the person it is for, such as a name or what they
          like) are sent to our
          server to build the plan. If you have allowed it, they are also sent to
          Anthropic to write the plan&apos;s description. See{" "}
          <strong>Who else sees it</strong> below.
        </p>
        <p>
          <strong>If you use Duro without an account:</strong> to use the
          assistant or subscribe without registering, the app creates an
          identifier for your device. It has no email or name attached. Your
          conversations and any subscription are stored against it.
        </p>
        <p>
          <strong>If you create an account:</strong> your email address (or the
          one Apple or Google shares when you sign in with them), the name,
          birthday and profile photo you choose to add, the plans you save, and
          your conversations with the assistant. The Duro team may read
          conversations with the assistant to see what people ask and to fix
          answers it gets wrong.
        </p>
        <p>
          <strong>If you subscribe to Duro Pro, or pay for a group:</strong>{" "}
          whether your subscription is active and when it renews. Payment is
          handled by the store you bought it from, or by Paystack if you paid
          on our website; we never see your card.
        </p>
        <p>
          <strong>When you book, report or turn on notifications:</strong> a
          reservation request records the venue, date and party size. A report
          records what you said was wrong and the screen and app version it came
          from. Notifications need a device token so reminders reach your phone.
        </p>
        <p>
          <strong>If you turn on Weekend ideas:</strong> to decide whether to
          send you what is on this weekend, what is new, or a nudge when it has
          been a while, we look at when you last saved a plan, what kind of plan
          you usually make, and whether you have one coming up. They are off
          until you turn them on, and you can turn them off in the app&apos;s
          profile at any time. Reminders about a plan you saved are sent either
          way.
        </p>
        <p>
          <strong>When something goes wrong in the app:</strong> the error, the
          screen it happened on, your app version and phone type, and your
          device identifier are sent to us, so we can fix it. Nothing you typed
          is included.
        </p>
        <p>
          <strong>When you ask for directions from where you are, or for
          somewhere near you:</strong> the app asks permission, then reads your
          phone&apos;s location once, while the app is open, at the moment you
          ask (a tap, or shaking your phone on the Where next screen), and
          sends it to our server to find the trotro stops and taxi routes, or
          the places, near you. It is used for that one answer and not
          stored. If you open Yango from a plan, the start point is passed to
          Yango. In Durobot, it is read only when you tap Share my location:
          our server turns it into the names of the nearest areas for that one
          reply, and only those names, never your position, reach the AI
          provider that writes it. Neither is saved with the conversation. On
          the Venues list, Near me is worked out on your phone: your location
          is read once when you tap it, and is not sent to us at all. Duro
          never reads your location in the background.
        </p>
        <p>
          <strong>When you talk to Durobot instead of typing:</strong> the app
          asks for the microphone and speech recognition, and listens only
          while you hold the mic button. Apple&apos;s speech recognition turns
          what you say into text, on your phone or on Apple&apos;s servers. Duro
          never receives or keeps the recording, only the words, which go
          wherever a typed message would.
        </p>
        <p>
          <strong>To decide where to add venues, and to improve plans:</strong> a
          record of each plan request: the area chosen (or, for &ldquo;near
          me&rdquo;, a square about a kilometre across, never your exact
          position), the occasion, party size, a budget range, the day, what you
          do not eat, whether you changed the starting budget, whether we found a
          plan, its total, and the dishes and drinks it ordered at each stop. It
          carries your app version and phone type, and a code made one way from
          your device identifier or account, so we can tell a returning planner
          from a new one without the record saying who you are. Venues see only
          totals from it, never anything about a person.
        </p>
        <p>
          <strong>To see how the app is used:</strong> the days you open the app,
          which questions of a plan you reach, what you search for under Venues
          and which places you open from there, your answer when the app asks
          whether you went on a plan, and how you heard about Duro if you tell
          us. Each carries your device identifier, phone type and app version,
          and your account when you are signed in.
        </p>
        <p>
          <strong>To suggest better places:</strong> which places in your plans
          you keep, swap out, save, share or open, which dishes you add or take
          off an order, and how long you spend on a venue&apos;s page, with your
          device identifier and, when you are signed in, your account. Duro
          learns from this which places people are glad to be sent to, and your
          own plans lean towards places and dishes like the ones you keep.
          Venues see only totals, never anything about a person. To make Duro
          forget all of it, use Reset what Duro has learned in the app&apos;s
          profile.
        </p>
        <p>
          <strong>When you recommend a dish:</strong> that your account
          recommends it. Other people see only the total number of
          recommendations, never who made them.
        </p>
        <p>
          <strong>When you review a place or say whether you&apos;d go back:</strong>{" "}
          what you wrote, whether the price was right, your vote, and the
          up and down votes and reports you give other reviews. Others see your
          review with your first name and initial; votes are shown only as
          totals. Whom you block is kept so their reviews stay hidden from you.
          Reports are read by the Duro team.
        </p>
        {/* Groups (27 Dec 2026). Every line here is what the code does: src/lib/rooms.ts, roomDuro.ts and /admin/groups. */}
        <p>
          <strong>If you start or join a group:</strong> which groups you are
          in, what you write there, the places and plans you send, your votes
          and answers, how far you have read, and whether you turned that
          group&apos;s notifications off. Everybody in the group sees your name,
          your photo and what you send, and so does anybody who joins later,
          because they can read back to the start. A plan you send is a copy,
          without the name or tastes of whoever you first made it for. If you
          pay for a group, nobody else in it is told that it is you.
        </p>
        <p>
          The Duro team does not read group chats. When somebody reports a
          message, the team sees that message, who wrote it and the reason
          given, and nothing around it. Before a message is passed on, our
          server checks it against a short list of slurs and threats. That is a
          list of words, not an AI, and nothing is kept of what it stops. When
          Duro looks for something in our catalogue and finds nothing, we keep
          what it searched for and the area, so we know what to add, without
          who asked or in which group.
        </p>
        <p>
          <strong>To run the service:</strong> how many assistant messages each
          account has used this month, and how much each request to Anthropic
          cost, so we can keep the free allowance fair and the bill paid.
        </p>
      </Section>

      <Section title="What we do not collect">
        <p>
          No location tracking or location history, no advertising identifiers, no contacts, and
          nothing from your photo library except a picture you choose for your
          profile. We do not sell anything to anyone, and we do not use your data
          for advertising.
        </p>
      </Section>

      <Section title="Who else sees it">
        <p>
          <strong>Anthropic</strong>, the company that makes the Claude AI models,
          receives what you type to the assistant and the planning answers used to
          write your plan&apos;s description. The app asks your permission before
          sending anything, and you can turn it off at any time under{" "}
          <strong>You</strong>. Anthropic processes it under its commercial terms,
          which do not permit using it to train models. Your email and account
          details are not sent.
        </p>
        <p>
          <strong>In a group</strong>, nothing goes to Anthropic until somebody
          in it writes @Duro. Then it gets the question, the group&apos;s name
          and day, the first names of the people in it, and what was said in the
          two weeks before, up to 40 messages. You are told this before you
          start or join a group.
        </p>
        {/*
          Google and the rest, 27 Dec 2026. This said "Nobody else" and had
          stopped being true: the plan check (planCheck.ts, 22 Oct) goes to
          Google's Gemini, and hosting, notifications and the map's roads were
          never named. Anything new that receives data belongs in this list.
        */}
        <p>
          <strong>Google</strong> checks plans for us. Before you see a plan,
          its Gemini AI model may read the occasion, how many people, the
          budget, the mood, the day and times, and the places and dishes in it,
          and say if something does not fit. It is never sent your name, who the
          plan is for, or anything you wrote in your own words. It is
          Google&apos;s free service, so Google may use what it is sent to
          improve its products, and its reviewers may read it. If you plan from
          the European Economic Area, the UK or Switzerland, this check is left
          out and nothing is sent.
        </p>
        <p>
          <strong>The companies that run parts of Duro for us.</strong> Our
          server runs on Vercel, and data is stored with Supabase. Subscriptions
          are managed through Apple, Google, RevenueCat and Paystack.
          Notifications and app updates are delivered by Expo, and then by Apple
          or Google; a notification carries the words you see in it, so one from
          a group carries the start of the message. Speaking to Durobot is
          turned into text by Apple. Venue facts come from Google Places, which
          is told nothing about you. The road drawn between the stops of a plan
          comes from the public OSRM route service, which the app sends the
          places&apos; positions and nothing else. Nobody else.
        </p>
        <p>
          A plan you share is readable by anyone with the link. That is the point
          of a share link, so only send it to people you mean to. A plan sent to
          a group opens only for the people in it. Anyone with a group&apos;s
          invite link can see its name, its day and how many people are in it,
          and can join.
        </p>
        <p>
          When somebody opens a shared plan, we count it, and whether they then
          tap to get the app, so we can tell whether sharing brings people in.
          The count holds which plan and its occasion, and nothing about the
          person: no account, no address, and nothing stored on their device.
        </p>
        <p>
          Somebody a plan was sent to can answer on its page: &quot;I&apos;m in&quot; or
          &quot;Can&apos;t make it&quot;, with their name and a message if they choose to
          type them. The answer goes to the person who made the plan and to
          nobody else, and is deleted with the plan. So that answering again
          changes the answer rather than adding one, their browser keeps a
          random number; we store only a scrambled form of it, which cannot be
          turned back into anything about them.
        </p>
      </Section>

      <Section title="Deleting your account">
        <p>
          Open the app, go to <strong>You</strong>, and choose{" "}
          <strong>Delete account</strong>. Your account, saved plans,
          conversations, reviews, message counts and notification settings are
          removed immediately, and so is everything you wrote, sent or voted on
          in a group. Records of how the app was used stay only against your
          phone&apos;s random device identifier, no longer linked to you, and
          reinstalling the app gives the phone a new one. Reports you filed
          about venues stay, with your name detached, because a closed venue is
          still closed.
        </p>
        <p>
          Deleting your account does not cancel a subscription bought in the App
          Store or on Google Play, to Duro Pro or for a group, because Apple or
          Google holds it rather than us. Cancel it first: on an iPhone, in
          Settings, under your name, then Subscriptions; on Android, in the Play
          Store app, under your profile, then Payments &amp; subscriptions. If you
          subscribed on our website, we cancel that for you before anything is
          deleted. A group you were paying for stays there for the others to
          read, and somebody else can take over paying.
        </p>
        <p>
          If you cannot get into the app, email{" "}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a> and we will do it for you.
        </p>
      </Section>

      {/*
        Added 3 Oct 2026, with Duro! on sale in the EU and the UK. The GDPR
        wants a policy to say who is responsible, on what basis each kind of
        data is used, how long it is kept, where it goes, and what people can
        ask for. Everything here repeats facts stated above; it adds the
        legal frame, not new practice.
      */}
      <Section title="If you are in the EU, the UK or Ghana">
        <p>
          <strong>Who is responsible.</strong> Duro is run by Darryl Amoatey,
          an individual in Accra, Ghana, who is the controller of the personal
          data described above. Reach us at{" "}
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a> for anything on this page.
        </p>
        <p>
          <strong>Why we may use it.</strong> Your account, saved plans,
          conversations, groups and subscription: to provide the service you
          asked for (contract). Sending your words to Anthropic for the assistant and
          plan descriptions: your consent, which you can withdraw under{" "}
          <strong>You</strong> at any time. The anonymous record of plan
          requests, counts of shared plans, and message and cost counts: our
          legitimate interest in running Duro fairly and deciding where to add
          venues, using data that does not say who you are. Checking group
          messages against a list of words, acting on reports, and having plans
          checked: our legitimate interest in keeping people safe and plans
          sensible. Records of how the
          app is used and error reports: our legitimate interest in making the
          app work and better. Weekend ideas: your consent, given and withdrawn
          with the switch in the app.
        </p>
        <p>
          <strong>How long we keep it.</strong> Account data, plans and
          conversations until you delete your account, when they are removed
          straight away. What you write in a group stays until you take it back,
          delete your account, or the last person leaves and the group is
          deleted. If you leave a group, what you wrote stays for the others, so
          take it back first if you would rather it did not. The words of a
          reported message are kept until the team has decided about it.
          Location is not stored at all. The request records and
          share counts are kept, because they do not say who anyone is. Records
          of how the app is used and error reports are kept against the random
          device identifier. Reports about venues are kept with your name
          detached.
        </p>
        <p>
          <strong>Where it goes.</strong> The services named under{" "}
          <strong>Who else sees it</strong> may process data outside your
          country, including in the United States. Where they do, they rely on
          the safeguards data-protection law provides for that, such as the
          European Commission&apos;s standard contractual clauses.
        </p>
        <p>
          <strong>Your rights.</strong> You can ask for a copy of your data, to
          correct it, to delete it, to restrict or object to how it is used, and
          to have it in a form you can take elsewhere. Most of this you can do
          in the app; for the rest, email us and we will answer within a month.
          You can also complain to the data protection authority where you live,
          or in Ghana to the Data Protection Commission.
        </p>
      </Section>

      <Section title="Children">
        <p>Duro is not intended for anyone under 13.</p>
      </Section>

      <Section title="Contact">
        <p>
          <a href={`mailto:${CONTACT}`}>{CONTACT}</a>
        </p>
      </Section>

      <p className="mt-10 text-[14px]">
        <Link href="/terms" className="underline underline-offset-2">
          Terms of use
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
