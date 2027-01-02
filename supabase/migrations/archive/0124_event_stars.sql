-- Starred events and films (owner, 2 Jan 2027: "also allow starring events to
-- get reminders"). A star is on one date of an event or an activity, or on one
-- showing of a film, because that is what somebody is reminded of.
--
-- The app reads, adds and removes its own rows directly, as with starred
-- places (0103). Free, and not counted among the ten: these do not lean
-- anybody's plans. There is nothing to cap, since an account can star each
-- thing once. When a reminder went out is the server's to write, and nobody
-- else's (api/cron/starred).
--
-- The imports change a listing in place and switch off one that is withdrawn,
-- so a star outlives them, and nobody is reminded of a night that is not on.
--
-- RLS on (0080). Run npm run audit:smoke afterwards.

create table if not exists public.event_stars (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  event_id uuid references public.events (id) on delete cascade,
  showing_id uuid references public.cinema_showtimes (id) on delete cascade,
  created_at timestamptz not null default now(),
  eve_sent_at timestamptz,
  day_sent_at timestamptz,
  constraint event_stars_one_thing check (num_nonnulls(event_id, showing_id) = 1),
  constraint event_stars_once_event unique (user_id, event_id),
  constraint event_stars_once_showing unique (user_id, showing_id)
);

create index if not exists event_stars_event_idx on public.event_stars (event_id) where event_id is not null;
create index if not exists event_stars_showing_idx on public.event_stars (showing_id) where showing_id is not null;

alter table public.event_stars enable row level security;
revoke all on public.event_stars from anon, authenticated;
grant select, delete on public.event_stars to authenticated;
grant insert (user_id, event_id, showing_id) on public.event_stars to authenticated;

drop policy if exists "event_stars: own read" on public.event_stars;
create policy "event_stars: own read" on public.event_stars for select to authenticated using (user_id = auth.uid());
drop policy if exists "event_stars: own add" on public.event_stars;
create policy "event_stars: own add" on public.event_stars for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "event_stars: own remove" on public.event_stars;
create policy "event_stars: own remove" on public.event_stars for delete to authenticated using (user_id = auth.uid());
