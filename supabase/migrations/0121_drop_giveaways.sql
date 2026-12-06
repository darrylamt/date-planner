-- 0121: the ticket giveaway is gone (removed 22 Nov 2026, b97cc82), and
-- nothing reads its tables. Both are empty apart from the CTRL row nobody
-- won; dropping them keeps the schema honest. Entries go first (they point
-- at giveaways).
drop table if exists public.giveaway_entries;
drop table if exists public.giveaways;
