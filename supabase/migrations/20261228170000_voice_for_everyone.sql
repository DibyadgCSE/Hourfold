-- Everyone can plan by voice now, 20 times a day each instead of 30, because all
-- of them share one free limit at Google. Asked for on 28 December 2026.
create or replace function public.count_voice_use() returns boolean
language plpgsql security definer set search_path = '' as
$$
declare
  today date := (now() at time zone 'utc')::date;
begin
  delete from upkeep.voice_uses u where u.user_id = auth.uid() and u.day < today;
  insert into upkeep.voice_uses as u (user_id, day, count)
  values (auth.uid(), today, 1)
  on conflict (user_id, day) do update set count = u.count + 1 where u.count < 20;
  return found;
end $$;
