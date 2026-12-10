import { Platform, Share } from "react-native";
import { afterSharing } from "./review";

/**
 * Share a line of text and a link to it.
 *
 * iOS hands the link over as its own item, so it must not be in the text as
 * well: apps that take both, WhatsApp and Messages among them, showed it twice
 * (owner, 10 Dec 2026: "the share link appeared twice"). Android has no
 * separate link, so there it goes at the end of the text. The plan share
 * (ItineraryView) has always done this.
 *
 * Resolves true when it was sent, not just when the sheet opened.
 */
export async function shareLink(text: string, url: string, { askForReview = false } = {}): Promise<boolean> {
  try {
    const result = await Share.share(Platform.OS === "ios" ? { message: text, url } : { message: `${text} ${url}` });
    const sent = result.action === Share.sharedAction;
    if (sent && askForReview) void afterSharing();
    return sent;
  } catch {
    return false;
  }
}
