-- 0120: venue reviews and "Would you go back?" (owner, 6 Dec 2026; the
-- reviews-first part of the community plan).
--
-- * venue_votes: a thumbs up or down per account per venue, from accounts at
--   least a week old (the server checks). weight is 2 when the account had a
--   saved plan with the venue in it, else 1; the score is weighted, the count
--   is people.
-- * venue_reviews: words about a venue, with "Was the price right?". One per
--   account per venue, edited in place. status 'visible', or 'held' when the
--   filter (phone numbers, links, abuse) or reports hold it for the team, or
--   'removed' by the team.
-- * review_votes: up or down on a review, to bring the useful ones up.
-- * review_reports: a report on a review, read in Admin -> Reviews.
-- * user_blocks: someone an account never wants to see reviews from.
--
-- Every write goes through the server (src/app/api/reviews), which checks
-- the account, filters the words and keeps the counts; reads go through it
-- too, so authors are shown by first name and initial only. No policies.

create table if not exists public.venue_votes (
  venue_id uuid not null references public.venues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  would_return boolean not null,
  weight smallint not null default 1 check (weight in (1, 2)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (venue_id, user_id)
);

create table if not exists public.venue_reviews (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 3 and 1200),
  price_right text check (price_right in ('yes', 'higher', 'lower')),
  -- The saved plan it came from, when it was written after an outing.
  plan_id uuid references public.plans(id) on delete set null,
  status text not null default 'visible' check (status in ('visible', 'held', 'removed')),
  held_reason text,
  ups integer not null default 0,
  downs integer not null default 0,
  reports integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (venue_id, user_id)
);
create index if not exists venue_reviews_venue_idx on public.venue_reviews (venue_id, status);

create table if not exists public.review_votes (
  review_id uuid not null references public.venue_reviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  primary key (review_id, user_id)
);

create table if not exists public.review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.venue_reviews(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  resolved boolean not null default false,
  unique (review_id, reporter_id)
);

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

alter table public.venue_votes enable row level security;
alter table public.venue_reviews enable row level security;
alter table public.review_votes enable row level security;
alter table public.review_reports enable row level security;
alter table public.user_blocks enable row level security;
revoke all on public.venue_votes, public.venue_reviews, public.review_votes, public.review_reports, public.user_blocks from anon, authenticated;
