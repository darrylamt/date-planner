-- 0122: event or activity (owner, 9 Dec 2026: "a painting class would be an
-- activity, a rave or food festival or party or dj set is an event").
--
-- An event happens on a night of its own: a rave, a party, a gig, a
-- festival, a play, a club night. An activity is something you go and do,
-- booked most days: a class, a workshop, go-karting, pottery, yoga, a tour.
-- Most of Gaderin's daily listings are activities.
--
-- events.is_activity holds the answer. Nobody has to send it: a trigger
-- guesses it on insert (and whenever it is set back to null) with
-- guess_is_activity(), the same rule as src/lib/eventKind.ts, so the Gaderin
-- and ticket imports, the planner portal and the venue portal need no change.
-- Admin → Events corrects it by hand, and a hand-set value is never guessed
-- over.
--
-- Safe to run more than once.

create or replace function public.guess_is_activity(p_title text, p_category text, p_source text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select case
    -- A one-off night, whatever its category.
    when coalesce(p_title, '') ~* '(party|\yrave\y|fest|concert|\ylive\y|homecoming|\yplays\y|pregame|new year|\yrun\y(?! club))' then false
    -- A class or a session.
    when coalesce(p_title, '') ~* '(\yclass(es)?\y|workshop|masterclass|making|painting|pottery|yoga|pilates|padel|lesson|weaving|tufting|bedazzl|tie\s*&\s*dye|creative club|\ycaf[eé](?![a-z]))' then true
    when coalesce(p_title, '') ~* 'brunch' then false
    when p_category in ('outdoor', 'sports', 'workshop', 'wellness', 'tours', 'history', 'run_club', 'sip_and_paint') then true
    -- Gaderin's arts listings are its studios' daily sessions; a show elsewhere is a night out.
    when p_category = 'arts' and coalesce(p_source, '') ~* 'thegaderin\.com' then true
    else false
  end
$$;

alter table public.events add column if not exists is_activity boolean;

update public.events
set is_activity = public.guess_is_activity(title, category, source_url)
where is_activity is null;

create or replace function public.events_fill_is_activity()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.is_activity is null then
    new.is_activity := public.guess_is_activity(new.title, new.category, new.source_url);
  end if;
  return new;
end
$$;

drop trigger if exists events_fill_is_activity on public.events;
create trigger events_fill_is_activity
before insert or update on public.events
for each row execute function public.events_fill_is_activity();

alter table public.events alter column is_activity set not null;

comment on column public.events.is_activity is
  'An activity (a class, a session, something booked most days) rather than an event (a night of its own). Guessed on insert by guess_is_activity(); corrected in Admin → Events.';

-- What it decided, for a look over (run on its own afterwards):
-- select is_activity, category, title, count(*)
-- from public.events where is_active and event_date >= current_date
-- group by 1, 2, 3 order by 1, 2, 3;
