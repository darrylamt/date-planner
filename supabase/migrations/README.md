# Migrations

Applied by pasting into the Supabase SQL editor. There is no migrations
ledger, so a file here is not proof it ran: probe the live schema if in doubt.

- `archive/` holds 0001–0099, believed run as of 28 October 2026 (0089–0099 probed:
  plan_signals is filling, admin_menu_stats answers, venue_pull and
  venue_embeddings are written, dish signals are accepted, venue_response
  gates, staff roles pass npm run staff:smoke, and every dish carries
  Gemini's dish_role, which npm run meal:smoke reads; usage_events takes
  events, rate_hit answers, stay_details and stay_rooms exist and are closed
  to anon, and npm run audit:smoke passes 23/23 after 0099).
- 0100_nudges.sql ran on 30 October 2026 (probed 4 Nov: notification_prefs
  holds people's choices, nudge_sends answers, anon sees neither); in `archive/`.
- 0101_trips.sql ran on 3 November 2026 (probed: 26 destinations and 50
  routes, both tables refuse anon, npm run audit:smoke 23/23); it is in
  `archive/` too. 0102_trip_demand.sql ran the same day (probed: the table
  answers the server and refuses anon both ways; audit:smoke 23/23).
  0103_venue_stars.sql ran the same day (probed: a free account stops at
  10, Pro does not, nobody sees or writes another's stars; audit:smoke 23/23).
- 0107_plan_responses.sql ran on 12 November 2026 (probed: the server reads
  it, anon can neither read nor write); in `archive/`.
- 0106_visitor_fees.sql ran on 11 November 2026 (entry_fee_visitor_ghs on
  venues, readable by the app); in `archive/`.
- 0105_venue_photo_credit.sql ran on 10 November 2026 (image_credit and
  image_source on venues, readable by the app); in `archive/`.
- 0104_featured_events.sql ran on 5 November 2026 (probed: featured_venues
  carries event_id and the rugby final's slot pointed at its event); in `archive/`.
- 0119_free_pro_weeks.sql and 0120_reviews.sql ran on 6 December 2026 (probed:
  pro_weeks and the five review tables exist and refuse the public; an
  entitlements row with source 'trial' passes the check; reviews:smoke 15/15);
  in `archive/`.
- 0118_ticket_listings.sql ran on 26 November 2026 (probed: refuses the public;
  the first import saved 227 listings); in `archive/`.
- 0117_giveaways.sql ran on 20 November 2026; the giveaway was removed on 22
  November and 0121 drops its tables; in `archive/`.
- 0115_claim_push_token.sql and 0116_blog_and_outreach.sql ran by 19 November 2026
  (probed: a second account claims a phone's token, signed out is refused;
  blog_posts readable, venue_outreach not; audit:smoke 23/23); in `archive/`.
- 0114_social_role.sql ran on 15 November 2026 (probed: a 'social' role row is
  accepted; staff:smoke 20/20); in `archive/`.
- 0113_star_lists_alerts.sql ran on 15 November 2026 (probed: stars:smoke 15/15,
  lists Pro-only and private, alerts silent on first look; audit:smoke 23/23); in `archive/`.
- 0112_plan_surprise.sql ran on 15 November 2026 (probed: plans.surprise
  reads false; audit:smoke 23/23); in `archive/`.
- 0111_venue_menu_style.sql ran on 15 November 2026 (probed: anyone reads a
  style, a signed-out insert is refused; audit:smoke 23/23); in `archive/`.
- 0109_qr_scans.sql ran by 15 November 2026 (probed: a 'qr' / 'menu'
  share_events row inserts); in `archive/`.
- 0108_chat_misses.sql ran on 13 November 2026; in `archive/`.
- 0110_paystack_pro.sql ran on 15 November 2026 (probed: entitlements has the
  paystack columns); in `archive/`.
- New migrations go here, at the top level, numbered on from 0100. Move them
  into `archive/` once they have been run.
- 0122_event_or_activity.sql ran on 9 December 2026 (probed: 467 upcoming rows, 405 activities and
  62 events, none null, SQL and src/lib/eventKind.ts agree on every row; the trigger guesses on insert,
  keeps a hand-set value, and re-guesses when set back to null).
- 0124_event_stars.sql ran on 2 January 2027 (probed: every column answers, and it knows its events and its
  film showings; signed out, reading, adding and removing are all refused; a star on nothing, on two things
  or by nobody is refused). audit:smoke's checks of one account against another have not been run yet; in `archive/`.
