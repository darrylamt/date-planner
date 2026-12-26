-- 0123: group chats (owner, 26 Dec 2026).
--
-- A group is a room: up to twelve people, one of whom pays for it and the
-- rest join free. They write to each other, vote, keep plans together, and
-- ask @Duro. Text only at the start: no pictures and no video.
--
-- * group_subscriptions: the group plan, one row per account that pays. Kept
--   apart from entitlements on purpose: paying for a group is not Pro, and a
--   renewal of one must never undo the other.
-- * rooms, room_members: the group and who is in it. A room with nobody
--   paying can be read and not written to. kind 'direct' is for the messages
--   between two people that come after this; nothing makes one yet.
-- * room_messages: words, a poll, a plan, Duro's answers, and "Ama joined".
-- * room_votes: a poll's answers, and who is in for a plan.
-- * room_plans: the group's plans in full; the message carries a summary.
-- * room_reports: read in Admin. Blocking reuses user_blocks (0120).
-- * room_questions: what @Duro has been asked this month, counted against
--   whoever pays, under a lock, the way consume_chat_message (0042) counts.
--
-- Every write goes through the server (src/app/api/rooms), which knows who
-- pays, screens the words and sends the pushes. The one thing a phone may
-- read directly is the messages of the groups it is in, because that is what
-- lets a message appear on the other phones the moment it is written:
-- Realtime applies the policy below to every row it sends. Votes and answers
-- are written into the message they belong to (room_tally), so they arrive
-- the same way and nothing else has to be published. Deletes are sent to
-- everybody listening, policy or not, with only the row's key; a message's
-- key is a number, where a vote's would say who voted.

/* ── who pays ─────────────────────────────────────────────────────────── */

create table if not exists public.group_subscriptions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'in_grace', 'expired')),
  source text check (source in ('apple', 'play', 'stripe', 'paystack', 'grant')),
  product text,
  /** Null never runs out: a grant by hand. */
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

/* ── the group and its people ─────────────────────────────────────────── */

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'group' check (kind in ('group', 'direct')),
  /** Temporary ones archive themselves (rooms_archive_due). */
  lifespan text not null default 'permanent' check (lifespan in ('permanent', 'temporary')),
  name text check (name is null or char_length(btrim(name)) between 1 and 50),
  /** 96 random bits from the server: the only way in. Remade when somebody is removed. */
  code text unique check (code is null or code ~ '^[A-Za-z0-9_-]{16}$'),
  created_by uuid references auth.users (id) on delete set null,
  /** Whose group plan covers it. Null, or a plan that has lapsed, and it can only be read. */
  payer_id uuid references auth.users (id) on delete set null,
  /** The day a temporary group is for, when there is one. */
  event_date date,
  archived_at timestamptz,
  max_members smallint not null default 12 check (max_members between 2 and 12),
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  check (kind = 'direct' or (name is not null and code is not null))
);
create index if not exists rooms_payer_idx on public.rooms (payer_id) where archived_at is null;

create table if not exists public.room_members (
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member')),
  muted boolean not null default false,
  /** The newest message they have seen, for the unread count. */
  last_read_id bigint not null default 0,
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists room_members_user_idx on public.room_members (user_id);

create table if not exists public.room_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.rooms (id) on delete cascade,
  /** Null for Duro and for the group's own notes. Deleting an account takes its words with it. */
  user_id uuid references auth.users (id) on delete cascade,
  kind text not null default 'text' check (kind in ('text', 'duro', 'poll', 'plan', 'system')),
  body text not null default '' check (char_length(body) <= 4000),
  /** Cards, a poll's choices, a plan in brief, and who voted for what. Never anything a member may not see. */
  meta jsonb not null default '{}'::jsonb check (jsonb_typeof(meta) = 'object'),
  reply_to bigint references public.room_messages (id) on delete set null,
  /** pending: Duro is still answering. held: reported, waiting for the team. removed: taken back or taken down. */
  status text not null default 'visible' check (status in ('visible', 'pending', 'held', 'removed')),
  /** The words of a reported message, for the team alone: not granted to anybody below. */
  held_body text,
  reports smallint not null default 0,
  /** Made on the phone, so a message sent twice over a bad line lands once. */
  client_id uuid,
  created_at timestamptz not null default now(),
  unique (room_id, client_id)
);
create index if not exists room_messages_room_idx on public.room_messages (room_id, id desc);

/* ── polls, and who is in for a plan ──────────────────────────────────── */

-- A poll is a message whose meta holds {question, options, multiple, closed};
-- a plan's choices are always the same three: 0 in, 1 maybe, 2 can't.
create table if not exists public.room_votes (
  message_id bigint not null references public.room_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  option smallint not null check (option between 0 and 7),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, option)
);
create index if not exists room_votes_user_idx on public.room_votes (user_id);

create table if not exists public.room_plans (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  /** The message that carries it: take that away and the plan goes too. */
  message_id bigint not null unique references public.room_messages (id) on delete cascade,
  title text not null,
  plan_date date,
  /** A copy, with whoever it was first made for taken out of it (rooms.ts). */
  inputs jsonb not null,
  itinerary jsonb not null,
  /** The one the group has settled on for that day. */
  chosen boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists room_plans_room_idx on public.room_plans (room_id, created_at desc);
create unique index if not exists room_plans_one_chosen on public.room_plans (room_id, plan_date) where chosen;

/* ── safety and counting ──────────────────────────────────────────────── */

create table if not exists public.room_reports (
  id uuid primary key default gen_random_uuid(),
  message_id bigint not null references public.room_messages (id) on delete cascade,
  reporter_id uuid not null references auth.users (id) on delete cascade,
  reason text check (reason is null or char_length(reason) <= 300),
  resolved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);
create index if not exists room_reports_open_idx on public.room_reports (created_at desc) where not resolved;

create table if not exists public.room_questions (
  payer_id uuid not null references auth.users (id) on delete cascade,
  period_start date not null,
  asked int not null default 0 check (asked >= 0),
  primary key (payer_id, period_start)
);

/* ── who may read ─────────────────────────────────────────────────────── */

/** Whether the caller is in this room. */
create or replace function public.in_room(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.room_members where room_id = p_room and user_id = auth.uid());
$$;

/** Whether the caller has blocked this person: their messages then never arrive. */
create or replace function public.i_blocked(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user is not null
     and exists (select 1 from public.user_blocks where blocker_id = auth.uid() and blocked_id = p_user);
$$;

alter table public.group_subscriptions enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_messages enable row level security;
alter table public.room_votes enable row level security;
alter table public.room_plans enable row level security;
alter table public.room_reports enable row level security;
alter table public.room_questions enable row level security;

revoke all on public.group_subscriptions, public.rooms, public.room_members, public.room_messages, public.room_votes,
  public.room_plans, public.room_reports, public.room_questions
  from anon, authenticated;

-- Named columns: not held_body, which is the words the team is judging, nor
-- how many people reported it.
grant select (id, room_id, user_id, kind, body, meta, reply_to, status, client_id, created_at) on public.room_messages to authenticated;

drop policy if exists room_messages_read on public.room_messages;
create policy room_messages_read on public.room_messages for select to authenticated
  using (public.in_room(room_id) and not public.i_blocked(user_id));

/* ── what the server does in one step ─────────────────────────────────── */

/** Paid for: somebody's group plan covers it and has not run out. */
create or replace function public.room_is_paid(p_room uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.rooms r
      join public.group_subscriptions s on s.user_id = r.payer_id
     where r.id = p_room
       and s.status in ('active', 'in_grace')
       and (s.expires_at is null or s.expires_at > now())
  );
$$;

/** The groups one person's plan is covering now. */
create or replace function public.rooms_covered(p_user uuid)
returns int
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int from public.rooms where payer_id = p_user and kind = 'group' and archived_at is null;
$$;

/*
 * A new group, with whoever makes it as its owner and its payer. Counted
 * under a lock on the person, so two taps cannot both take the last place.
 * Null when they already have as many as one group plan covers.
 */
create or replace function public.room_create(
  p_user uuid,
  p_name text,
  p_lifespan text,
  p_event_date date,
  p_code text,
  p_limit int
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('rooms:' || p_user::text, 0));
  if public.rooms_covered(p_user) >= p_limit then
    return null;
  end if;
  insert into public.rooms (name, lifespan, event_date, code, created_by, payer_id)
  values (btrim(p_name), p_lifespan, case when p_lifespan = 'temporary' then p_event_date end, p_code, p_user, p_user)
  returning id into v_room;
  insert into public.room_members (room_id, user_id, role) values (v_room, p_user, 'owner');
  return v_room;
end;
$$;

/*
 * Join by the link. The room is locked while the places are counted, so the
 * twelfth place goes to one person. outcome: joined, already, no_room,
 * archived, unpaid or full.
 */
create or replace function public.room_join(p_code text, p_user uuid)
returns table (room uuid, outcome text)
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.rooms;
begin
  select * into v from public.rooms r where r.code = p_code and r.kind = 'group' for update;
  if not found then
    return query select null::uuid, 'no_room'::text;
    return;
  end if;
  if exists (select 1 from public.room_members m where m.room_id = v.id and m.user_id = p_user) then
    return query select v.id, 'already'::text;
    return;
  end if;
  if v.archived_at is not null then
    return query select v.id, 'archived'::text;
    return;
  end if;
  if not public.room_is_paid(v.id) then
    return query select v.id, 'unpaid'::text;
    return;
  end if;
  if (select count(*) from public.room_members m where m.room_id = v.id) >= v.max_members then
    return query select v.id, 'full'::text;
    return;
  end if;
  -- What was said before they came was not said to them, so it is not unread.
  insert into public.room_members (room_id, user_id, last_read_id)
  values (v.id, p_user, coalesce((select max(x.id) from public.room_messages x where x.room_id = v.id), 0));
  return query select v.id, 'joined'::text;
end;
$$;

/*
 * Who voted for what, written into the message itself: meta.votes is one
 * list of people for each choice, in the order they chose it.
 */
create or replace function public.room_tally(p_message bigint)
returns void
language sql
security definer
set search_path = public
as $$
  update public.room_messages m
     set meta = jsonb_set(m.meta, '{votes}', (
           select jsonb_agg(coalesce(v.who, '[]'::jsonb) order by i.n)
             from generate_series(0, case when m.kind = 'plan' then 2 else jsonb_array_length(m.meta -> 'options') - 1 end) as i(n)
             left join lateral (
               select jsonb_agg(x.user_id order by x.created_at, x.user_id) as who
                 from public.room_votes x
                where x.message_id = m.id and x.option = i.n
             ) v on true
         ))
   where m.id = p_message
     and (m.kind = 'plan' or (m.kind = 'poll' and jsonb_typeof(m.meta -> 'options') = 'array'));
$$;

/**
 * One person's answer to a poll, or whether they are in for a plan, in place
 * of the one before. An empty list takes it back. False when it is closed,
 * gone, or not theirs to answer.
 */
create or replace function public.room_vote(p_message bigint, p_user uuid, p_options smallint[])
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.room_messages;
  v_choices int;
begin
  select * into v from public.room_messages where id = p_message for update;
  if not found
     or v.status <> 'visible'
     or v.kind not in ('poll', 'plan')
     or coalesce((v.meta ->> 'closed')::boolean, false)
     or not exists (select 1 from public.room_members m where m.room_id = v.room_id and m.user_id = p_user) then
    return false;
  end if;
  v_choices := case when v.kind = 'plan' then 3 else jsonb_array_length(v.meta -> 'options') end;
  if (coalesce(array_length(p_options, 1), 0) > 1 and not (v.kind = 'poll' and coalesce((v.meta ->> 'multiple')::boolean, false)))
     or exists (select 1 from unnest(p_options) o where o is null or o < 0 or o >= v_choices) then
    return false;
  end if;
  delete from public.room_votes where message_id = p_message and user_id = p_user;
  insert into public.room_votes (message_id, user_id, option)
  select p_message, p_user, o from (select distinct unnest(p_options) as o) picked;
  perform public.room_tally(p_message);
  return true;
end;
$$;

/*
 * Somebody has gone, by leaving, by being removed, or with their account. An
 * owner who goes hands the group to its longest standing admin, else member.
 * A payer who goes stops paying for it, and it waits, readable, for somebody
 * to take that over. The last one out takes the group with them.
 */
create or replace function public.room_member_gone()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_message bigint;
begin
  if not exists (select 1 from public.rooms where id = old.room_id) then
    return null;
  end if;
  if not exists (select 1 from public.room_members where room_id = old.room_id) then
    delete from public.rooms where id = old.room_id;
    return null;
  end if;
  update public.rooms set payer_id = null where id = old.room_id and payer_id = old.user_id;
  if not exists (select 1 from public.room_members where room_id = old.room_id and role = 'owner') then
    update public.room_members m
       set role = 'owner'
     where m.room_id = old.room_id
       and m.user_id = (
         select x.user_id from public.room_members x
          where x.room_id = old.room_id
          order by (x.role = 'admin') desc, x.joined_at, x.user_id
          limit 1
       );
  end if;
  for v_message in
    delete from public.room_votes v
     using public.room_messages m
     where m.id = v.message_id and m.room_id = old.room_id and v.user_id = old.user_id
    returning v.message_id
  loop
    perform public.room_tally(v_message);
  end loop;
  return null;
end;
$$;
drop trigger if exists room_member_gone on public.room_members;
create trigger room_member_gone after delete on public.room_members
  for each row execute function public.room_member_gone();

/** Leave, or be removed: one at a time for a room, so two owners leaving at once still leaves one. */
create or replace function public.room_leave(p_room uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform 1 from public.rooms where id = p_room for update;
  delete from public.room_members where room_id = p_room and user_id = p_user;
end;
$$;

/** Take over paying for a group you are in. False when your plan does not run, or covers as many as it can. */
create or replace function public.room_take_over(p_room uuid, p_user uuid, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payer uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('rooms:' || p_user::text, 0));
  select payer_id into v_payer from public.rooms where id = p_room for update;
  if v_payer is not distinct from p_user then
    return true;
  end if;
  if not exists (select 1 from public.room_members where room_id = p_room and user_id = p_user)
     or not exists (
       select 1 from public.group_subscriptions
        where user_id = p_user and status in ('active', 'in_grace') and (expires_at is null or expires_at > now())
     )
     or public.rooms_covered(p_user) >= p_limit then
    return false;
  end if;
  update public.rooms set payer_id = p_user where id = p_room;
  return true;
end;
$$;

/** Bring an archived group back. False when its payer's plan already covers as many as it can. */
create or replace function public.room_unarchive(p_room uuid, p_limit int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payer uuid;
begin
  select payer_id into v_payer from public.rooms where id = p_room;
  if v_payer is not null then
    perform pg_advisory_xact_lock(hashtextextended('rooms:' || v_payer::text, 0));
    if public.rooms_covered(v_payer) >= p_limit then
      return false;
    end if;
  end if;
  -- Kept from being put away again tonight: its day is over, so it lives on quiet days from here.
  update public.rooms set archived_at = null, event_date = null, last_message_at = now() where id = p_room;
  return true;
end;
$$;

/*
 * One question to @Duro, counted against whoever pays, across every group
 * they pay for. reason: ok, unpaid or spent.
 */
create or replace function public.consume_room_question(p_room uuid, p_monthly int)
returns table (reason text, asked int, allowance int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payer uuid;
  v_period date := date_trunc('month', (now() at time zone 'utc'))::date;
  v_asked int;
begin
  if not public.room_is_paid(p_room) then
    return query select 'unpaid'::text, 0, p_monthly;
    return;
  end if;
  select r.payer_id into v_payer from public.rooms r where r.id = p_room;
  insert into public.room_questions (payer_id, period_start) values (v_payer, v_period)
  on conflict (payer_id, period_start) do nothing;
  select q.asked into v_asked from public.room_questions q where q.payer_id = v_payer and q.period_start = v_period for update;
  if v_asked >= p_monthly then
    return query select 'spent'::text, v_asked, p_monthly;
    return;
  end if;
  update public.room_questions q set asked = q.asked + 1 where q.payer_id = v_payer and q.period_start = v_period;
  return query select 'ok'::text, v_asked + 1, p_monthly;
end;
$$;

/** Give one back, when Duro never answered it. */
create or replace function public.refund_room_question(p_room uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.room_questions q
     set asked = greatest(0, q.asked - 1)
    from public.rooms r
   where r.id = p_room
     and q.payer_id = r.payer_id
     and q.period_start = date_trunc('month', (now() at time zone 'utc'))::date;
$$;

/** Settle on a plan, or unsettle it. One for each day; the messages say so, so every phone hears of it. */
create or replace function public.room_choose_plan(p_plan uuid, p_on boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.room_plans;
begin
  select * into v from public.room_plans where id = p_plan;
  if not found then
    return;
  end if;
  perform 1 from public.rooms where id = v.room_id for update;
  if p_on then
    with others as (
      update public.room_plans set chosen = false
       where room_id = v.room_id and chosen and id <> v.id and plan_date is not distinct from v.plan_date
      returning message_id
    )
    update public.room_messages m set meta = m.meta - 'chosen' from others o where m.id = o.message_id;
  end if;
  update public.room_plans set chosen = p_on where id = v.id;
  update public.room_messages
     set meta = case when p_on then jsonb_set(meta, '{chosen}', 'true'::jsonb) else meta - 'chosen' end
   where id = v.message_id;
end;
$$;

/**
 * Take a message away. Its words go too, unless somebody has reported them,
 * when the team keeps them to judge.
 */
create or replace function public.room_remove_message(p_message bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.room_messages
     set status = 'removed',
         held_body = case when reports > 0 then coalesce(held_body, nullif(body, ''), meta ->> 'question') end,
         body = '',
         meta = '{}'::jsonb
   where id = p_message and status <> 'removed';
  delete from public.room_votes where message_id = p_message;
  delete from public.room_plans where message_id = p_message;
end;
$$;

/** Report one, once each. At p_hold reports it is hidden until the team looks. True when that hid it. */
create or replace function public.room_report(p_message bigint, p_user uuid, p_reason text, p_hold int)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v public.room_messages;
begin
  select * into v from public.room_messages where id = p_message for update;
  if not found or v.status = 'removed'
     or not exists (select 1 from public.room_members m where m.room_id = v.room_id and m.user_id = p_user) then
    return false;
  end if;
  insert into public.room_reports (message_id, reporter_id, reason) values (p_message, p_user, p_reason)
  on conflict (message_id, reporter_id) do nothing;
  if not found then
    return false;
  end if;
  update public.room_messages set reports = reports + 1 where id = p_message;
  if v.reports + 1 >= p_hold and v.status = 'visible' then
    update public.room_messages set status = 'held', held_body = body, body = '' where id = p_message;
    return true;
  end if;
  return false;
end;
$$;

/** One person's groups, newest talk first: what the list shows, in one read. */
create or replace function public.rooms_for(p_user uuid)
returns table (
  id uuid,
  name text,
  lifespan text,
  event_date date,
  archived_at timestamptz,
  last_message_at timestamptz,
  role text,
  muted boolean,
  paid boolean,
  i_pay boolean,
  members int,
  unread int,
  last_kind text,
  last_body text,
  last_user uuid,
  last_name text,
  last_status text
)
language sql
stable
security definer
set search_path = public
as $$
  select r.id, r.name, r.lifespan, r.event_date, r.archived_at, r.last_message_at,
         m.role, m.muted, public.room_is_paid(r.id), r.payer_id is not distinct from p_user,
         (select count(*)::int from public.room_members x where x.room_id = r.id),
         (select count(*)::int from (
            select 1 from public.room_messages x
             where x.room_id = r.id and x.id > m.last_read_id
               and x.user_id is distinct from p_user and x.kind <> 'system' and x.status = 'visible'
               and not exists (select 1 from public.user_blocks b where b.blocker_id = p_user and b.blocked_id = x.user_id)
             limit 100
          ) u),
         l.kind, left(case when l.kind = 'poll' then coalesce(l.meta ->> 'question', '') when l.kind = 'plan' then coalesce(l.meta #>> '{plan,title}', '') else l.body end, 140),
         l.user_id, p.display_name, l.status
    from public.room_members m
    join public.rooms r on r.id = m.room_id
    left join lateral (
      select x.kind, x.body, x.meta, x.user_id, x.status
        from public.room_messages x
       where x.room_id = r.id
         and not exists (select 1 from public.user_blocks b where b.blocker_id = p_user and b.blocked_id = x.user_id)
       order by x.id desc
       limit 1
    ) l on true
    left join public.profiles p on p.id = l.user_id
   where m.user_id = p_user and r.kind = 'group'
   order by (r.archived_at is not null), r.last_message_at desc;
$$;

/*
 * Temporary groups put themselves away: three days after their day, or after
 * thirty days of nobody writing when they have none. Archived is read-only,
 * not gone. Run nightly by the reminders cron.
 */
create or replace function public.rooms_archive_due()
returns int
language sql
security definer
set search_path = public
as $$
  with done as (
    update public.rooms
       set archived_at = now()
     where kind = 'group' and lifespan = 'temporary' and archived_at is null
       and case
             when event_date is not null then event_date + 3 < (now() at time zone 'utc')::date
             else last_message_at < now() - interval '30 days'
           end
    returning 1
  )
  select count(*)::int from done;
$$;

create or replace function public.room_messages_touch()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.rooms set last_message_at = new.created_at where id = new.room_id;
  return new;
end;
$$;
drop trigger if exists room_messages_touch on public.room_messages;
create trigger room_messages_touch after insert on public.room_messages
  for each row execute function public.room_messages_touch();

-- The two the policy asks are for members; everything else is the server's alone.
revoke all on function public.in_room(uuid), public.i_blocked(uuid) from public, anon;
grant execute on function public.in_room(uuid), public.i_blocked(uuid) to authenticated, service_role;
revoke all on function
  public.room_is_paid(uuid), public.rooms_covered(uuid), public.room_create(uuid, text, text, date, text, int),
  public.room_join(text, uuid), public.room_tally(bigint), public.room_vote(bigint, uuid, smallint[]), public.room_member_gone(),
  public.room_leave(uuid, uuid), public.room_take_over(uuid, uuid, int), public.room_unarchive(uuid, int),
  public.consume_room_question(uuid, int), public.refund_room_question(uuid), public.room_choose_plan(uuid, boolean),
  public.room_remove_message(bigint), public.room_report(bigint, uuid, text, int), public.rooms_for(uuid),
  public.rooms_archive_due(), public.room_messages_touch()
  from public, anon, authenticated;
grant execute on function
  public.room_is_paid(uuid), public.rooms_covered(uuid), public.room_create(uuid, text, text, date, text, int),
  public.room_join(text, uuid), public.room_tally(bigint), public.room_vote(bigint, uuid, smallint[]),
  public.room_leave(uuid, uuid), public.room_take_over(uuid, uuid, int), public.room_unarchive(uuid, int),
  public.consume_room_question(uuid, int), public.refund_room_question(uuid), public.room_choose_plan(uuid, boolean),
  public.room_remove_message(bigint), public.room_report(bigint, uuid, text, int), public.rooms_for(uuid),
  public.rooms_archive_due()
  to service_role;

-- The messages, sent live to the members' phones, each checked against the policy above.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'room_messages') then
    alter publication supabase_realtime add table public.room_messages;
  end if;
end;
$$;
