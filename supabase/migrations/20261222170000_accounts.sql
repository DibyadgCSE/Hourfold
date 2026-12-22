-- Saves the answers from the first-day setup in one go, so a dropped connection
-- cannot leave half of them. A second call, from another tab or device, keeps
-- what was saved first.
create function public.finish_setup(day_start smallint, day_end smallint, time_zone text, area_names text[])
returns void language plpgsql security invoker set search_path = '' as
$$ begin
  insert into public.profiles (day_start, day_end, time_zone)
  values (finish_setup.day_start, finish_setup.day_end, finish_setup.time_zone)
  on conflict (user_id) do nothing;

  if found then
    insert into public.areas (name, position)
    select btrim(area.name), area.place - 1
    from unnest(area_names) with ordinality as area (name, place);
  end if;
end $$;

-- Removes the account of whoever calls it. Every table refers to auth.users
-- with "on delete cascade", so everything they saved goes with it. It takes no
-- arguments, so nobody can name another person's account.
create function public.delete_my_account()
returns void language sql security definer set search_path = '' as
$$ delete from auth.users where id = (select auth.uid()) $$;

revoke all on function public.finish_setup(smallint, smallint, text, text[]) from public, anon;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.finish_setup(smallint, smallint, text, text[]) to authenticated;
grant execute on function public.delete_my_account() to authenticated;
