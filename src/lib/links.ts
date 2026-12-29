/**
 * Duro! on the App Store, in whichever country the visitor is. Apple finds the
 * app by its id: the old address carried "/gh/" and "adurogh", which still work
 * but sent everybody to the Ghana store, and the app is now in 174 countries.
 *
 * Linked with rel="noopener" and never "noreferrer": App Store Connect counts
 * installs by the web page that sent them, and a stripped referrer counts as
 * nobody.
 */
export const APP_STORE_URL = "https://apps.apple.com/app/id6809005685";

/*
 * Apple's provider token for this developer account, which a campaign link
 * needs before App Store Connect will count it. Confirmed against a link App
 * Store Connect generated (App Analytics → Acquisition → Campaigns), whose
 * shape the campaign links below copy exactly.
 */
const PROVIDER_TOKEN = "129316181";
const CAMPAIGN_BASE = "https://apps.apple.com/app/apple-store/id6809005685";

/** Where on the web an App Store tap came from, as App Store Connect will list it. */
export type StoreCampaign = "shared_plan" | "get_page" | "home_page" | "name_poll" | "split_bill" | "group_invite" | "shared_place" | "shared_film" | "shared_guide" | "blog" | "menu_page" | "pro_page";

/**
 * The App Store link tagged with where it was tapped, so downloads can be
 * counted per place: App Store Connect → App Analytics → Acquisition → Campaigns.
 */
export const storeLink = (campaign: StoreCampaign) => `${CAMPAIGN_BASE}?pt=${PROVIDER_TOKEN}&ct=${campaign}&mt=8`;

/**
 * Safari's own app banner on a shared page (/v, /e, /film, /place, /guide): "Open"
 * when Duro! is on the iPhone, handing the app this page's address, which it
 * routes to the same thing; "Get" when it isn't. The page's Open in Duro!
 * button can't tell, and without the app Safari answers it with "address is
 * invalid" (owner, 10 Dec 2026: "does the button open in duro actually work?").
 */
export const appBanner = (path: string) => ({ appId: "6809005685", appArgument: `https://www.duroplans.com${path}` });
