-- A plan can go on after midnight. It stays one block on the day it starts, and
-- plan_end keeps counting: 1500 is 01:00 on the next day.
alter table public.blocks
  drop constraint plan_ends_after_it_starts,
  add constraint plan_ends_after_it_starts check (
    plan_start is null
    or (plan_start >= 0 and plan_start < 1440 and plan_end > plan_start and plan_end <= plan_start + 1440)
  );
