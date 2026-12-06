-- 0119: free Pro weeks (owner, 6 Dec 2026).
--
-- Two ways to a week of Pro, each once per account, given by Duro! itself
-- (no store involved): 'trial', offered after a first plan; and 'share',
-- when a friend answers "Are you in?" on a plan the account shared. The
-- week itself is an entitlements row (tier 'pro', expires_at a week on,
-- source 'trial' or 'share'), which every Pro check already reads with its
-- end date. This table only remembers who has had which, so neither is given
-- twice. Written by the server alone (service role): no policies.

create table if not exists public.pro_weeks (
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('trial', 'share')),
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (user_id, source)
);

alter table public.pro_weeks enable row level security;
revoke all on public.pro_weeks from anon, authenticated;

-- The free week is written to entitlements with source 'trial' or 'share':
-- the source list (last set by 0110) gains both.
alter table public.entitlements drop constraint if exists entitlements_source_check;
alter table public.entitlements
  add constraint entitlements_source_check
  check (source is null or source in ('apple', 'play', 'stripe', 'grant', 'paystack', 'trial', 'share'));
