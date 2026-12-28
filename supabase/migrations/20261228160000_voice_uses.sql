-- Counts how often someone plans by voice on a day, because everyone shares one
-- free limit at Google. No recording and no text is kept. Approved on
-- 28 December 2026.
--
-- It is in "upkeep", which the browser cannot reach.
create table upkeep.voice_uses (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null,
  count   smallint not null,
  primary key (user_id, day)
);

-- Counts one more for whoever calls it. False when today's 30 are used up. It
-- takes no arguments, so nobody can use up another person's.
create function public.count_voice_use() returns boolean
language plpgsql security definer set search_path = '' as
$$
declare
  today date := (now() at time zone 'utc')::date;
begin
  delete from upkeep.voice_uses u where u.user_id = auth.uid() and u.day < today;
  insert into upkeep.voice_uses as u (user_id, day, count)
  values (auth.uid(), today, 1)
  on conflict (user_id, day) do update set count = u.count + 1 where u.count < 30;
  return found;
end $$;

revoke all on function public.count_voice_use() from public, anon;
grant execute on function public.count_voice_use() to authenticated;
