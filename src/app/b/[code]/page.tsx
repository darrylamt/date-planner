import type { Metadata } from "next";
import { AppScreen } from "@/components/site/AppScreen";
import { figure, PriceRow } from "@/components/site/Price";
import { Site } from "@/components/site/Site";
import { StoreBadge } from "@/components/site/StoreBadge";
import { isMeName, readBill } from "@/lib/billLink";
import { ghs } from "@/lib/format";
import { storeLink } from "@/lib/links";
import { BillView, CopyNumber } from "./BillClient";

/** How a name on the bill reads to somebody who is not the sender. */
const shown = (name: string) => (isMeName(name) ? "The sender" : name);

export async function generateMetadata({ params }: { params: { code: string } }): Promise<Metadata> {
  const bill = readBill(params.code);
  const base: Metadata = { robots: { index: false, follow: false } };
  if (!bill) return { ...base, title: "A bill split on Duro!" };
  const payer = shown(bill.p[bill.w][0]);
  const title = `${bill.t ? `${bill.t}: ` : ""}${ghs(bill.c)}, split ${bill.p.length} ways`;
  const description = `${payer} paid. See your share, and where to send it.`;
  return { ...base, title, description, openGraph: { title, description, siteName: "Duro!" }, twitter: { card: "summary_large_image", title, description } };
}

/**
 * A bill split in the app, opened from the group chat (rebuilt 28 Dec 2026).
 *
 * Everybody in the group gets the link, and most of them do not have Duro!. So
 * it is the bill itself, set as a bill is: each name, dots, what they owe. Then
 * where to send it, and after that what made it, for the next night out.
 * Nothing on it is stored anywhere; it is read from the link (lib/billLink.ts),
 * which is also why it says who worked the shares out: anybody can write a link.
 */
export default function SharedBillPage({ params }: { params: { code: string } }) {
  const bill = readBill(params.code);

  if (!bill) {
    return (
      <Site frame="quiet" campaign="split_bill">
        <div className="s-wrap s-lost">
          <h1 className="s-h1">This bill won’t open</h1>
          <p className="s-lede">The link was cut short on its way to you. Ask whoever sent it to share it again from Duro!</p>
        </div>
      </Site>
    );
  }

  const payer = bill.p[bill.w][0];
  const me = isMeName(payer);
  const title = bill.t || "The bill";
  return (
    <Site frame="quiet" action={null}>
      <BillView />
      <div className="s-wrap s-beside s-split">
        <div>
          <h1 className={`s-h1 ${title.length > 22 ? "s-split-long" : ""}`}>{title}</h1>
          <p className="s-lede">{me ? "Whoever sent you this paid." : `${payer} paid.`} Find your name.</p>

          <div className="s-bill">
            <ul className="s-split-rows">
              {bill.p.map(([name, share], i) => (
                <PriceRow key={`${name}-${i}`} as="li" price={share}>
                  {shown(name)}
                  {i === bill.w ? <small>paid</small> : null}
                </PriceRow>
              ))}
            </ul>
            <div className="s-sum">
              <div className="s-row s-poster">
                <span>Total</span>
                <span className="s-dots" aria-hidden />
                <span className="s-fig">
                  <small>GHS</small>
                  {figure(bill.c)}
                </span>
              </div>
            </div>
          </div>

          <section className="s-split-send">
            <h2 className="s-h2">{me ? "Send yours to them" : `Send yours to ${payer}`}</h2>
            {bill.m ? <CopyNumber number={bill.m} /> : <p>There is no MoMo number on this one. Ask {me ? "for it" : payer} in the chat.</p>}
            <p className="s-note">The shares were worked out in the Duro! app by whoever sent this link.</p>
          </section>

          <section className="s-split-next">
            <h2 className="s-h2">Split the next one yourself</h2>
            <p>Put in the bill, say who had what, or spin the wheel for who pays. Duro! is free on iPhone.</p>
            <StoreBadge href={storeLink("split_bill")} page="split" qr />
          </section>
        </div>
        <AppScreen name="split" alt="Splitting a bill in Duro!: each name with their share" />
      </div>
    </Site>
  );
}
