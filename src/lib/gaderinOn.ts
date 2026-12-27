/**
 * Gaderin activities that can still become an event: the ones that repeat,
 * and the ones whose day hasn't passed (scrape-gaderin.ts, datesOf). Of the
 * 389 waiting for a venue on 27 December 2026, 313 had already happened, and
 * nothing anybody did with those would ever show in the app.
 *
 * For PostgREST: `.or(gaderinStillOn())`. Used by the page and its count.
 */
export const gaderinStillOn = (today = new Date().toISOString().slice(0, 10)) => `is_recurring.eq.true,event_date.gte.${today}`;
