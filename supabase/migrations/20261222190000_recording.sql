-- Saves changes to a person's day in one go, so a dropped connection cannot
-- leave half of them. Each change is an object with the id of its row and only
-- the columns to set. A row that does not exist yet is added.
--
-- A change can also hold:
--   version       the updated_at it was based on; refused if the row is newer
--   only_running  for a recording: does nothing once it has ended, so a Stop
--                 that arrives late cannot overwrite another one
--
-- stop_running_at ends whatever is recording first, on any device. The answer
-- holds every row that was saved. Changes are applied in the given order.
create function public.save_day(
  changed_blocks jsonb default '[]',
  changed_recordings jsonb default '[]',
  changed_blank_times jsonb default '[]',
  stop_running_at timestamptz default null
) returns jsonb language plpgsql security invoker set search_path = '' as
$$
declare
  change jsonb;
  block public.blocks;
  recording public.recordings;
  blank public.blank_times;
  saved_blocks jsonb := '[]';
  saved_recordings jsonb := '[]';
  saved_blank_times jsonb := '[]';
begin
  if stop_running_at is not null then
    update public.recordings r
    set ended_at = greatest(stop_running_at, r.started_at + interval '1 second')
    where r.ended_at is null and r.deleted_at is null
      and r.id not in (select (c ->> 'id')::uuid from jsonb_array_elements(changed_recordings) c)
    returning r.* into recording;
    if found then saved_recordings := saved_recordings || to_jsonb(recording); end if;
  end if;

  for change in select jsonb_array_elements(changed_blocks) loop
    select b.* into block from public.blocks b where b.id = (change ->> 'id')::uuid for update;
    if found then
      perform public.check_change(change, block.updated_at, block.deleted_at);
      block := jsonb_populate_record(block, change);
      update public.blocks b
      set day = block.day, name = block.name, project_id = block.project_id, area_id = block.area_id,
          task_id = block.task_id, plan_start = block.plan_start, plan_end = block.plan_end,
          skipped = block.skipped, deleted_at = block.deleted_at
      where b.id = block.id returning b.* into block;
    else
      block := jsonb_populate_record(null::public.blocks, change);
      insert into public.blocks as b (id, day, name, project_id, area_id, task_id, plan_start, plan_end, skipped)
      values (block.id, block.day, block.name, block.project_id, block.area_id, block.task_id,
              block.plan_start, block.plan_end, coalesce(block.skipped, false))
      returning b.* into block;
    end if;
    saved_blocks := saved_blocks || to_jsonb(block);
  end loop;

  for change in select jsonb_array_elements(changed_recordings) loop
    select r.* into recording from public.recordings r where r.id = (change ->> 'id')::uuid for update;
    if found then
      continue when change ? 'only_running' and (recording.ended_at is not null or recording.deleted_at is not null);
      perform public.check_change(change, recording.updated_at, recording.deleted_at);
      recording := jsonb_populate_record(recording, change);
      update public.recordings r
      set block_id = recording.block_id, started_at = recording.started_at, ended_at = recording.ended_at,
          time_zone = recording.time_zone, deleted_at = recording.deleted_at
      where r.id = recording.id returning r.* into recording;
    else
      continue when change ? 'only_running';
      recording := jsonb_populate_record(null::public.recordings, change);
      insert into public.recordings as r (id, block_id, started_at, ended_at, time_zone)
      values (recording.id, recording.block_id, recording.started_at, recording.ended_at, recording.time_zone)
      returning r.* into recording;
    end if;
    saved_recordings := saved_recordings || to_jsonb(recording);
  end loop;

  for change in select jsonb_array_elements(changed_blank_times) loop
    select t.* into blank from public.blank_times t where t.id = (change ->> 'id')::uuid for update;
    if found then
      perform public.check_change(change, blank.updated_at, blank.deleted_at);
      blank := jsonb_populate_record(blank, change);
      update public.blank_times t
      set day = blank.day, from_minute = blank.from_minute, to_minute = blank.to_minute, deleted_at = blank.deleted_at
      where t.id = blank.id returning t.* into blank;
    else
      blank := jsonb_populate_record(null::public.blank_times, change);
      insert into public.blank_times as t (id, day, from_minute, to_minute)
      values (blank.id, blank.day, blank.from_minute, blank.to_minute)
      returning t.* into blank;
    end if;
    saved_blank_times := saved_blank_times || to_jsonb(blank);
  end loop;

  return jsonb_build_object(
    'blocks', saved_blocks, 'recordings', saved_recordings, 'blank_times', saved_blank_times);
end $$;

-- Refuses a change to a row that is newer than the change knows, or that was
-- deleted, unless the change is about the deletion itself.
create function public.check_change(change jsonb, updated_at timestamptz, deleted_at timestamptz)
returns void language plpgsql stable set search_path = '' as
$$ begin
  if change ? 'version' and (change ->> 'version')::timestamptz <> updated_at then
    raise exception 'changed since' using errcode = 'HF001';
  end if;
  if deleted_at is not null and not change ? 'deleted_at' then
    raise exception 'deleted' using errcode = 'HF002';
  end if;
end $$;

-- Lets a device notice that its own clock is wrong.
create function public.server_time() returns timestamptz language sql stable set search_path = '' as
$$ select now() $$;

revoke all on function public.save_day(jsonb, jsonb, jsonb, timestamptz) from public, anon;
revoke all on function public.check_change(jsonb, timestamptz, timestamptz) from public, anon;
revoke all on function public.server_time() from public, anon;
grant execute on function public.save_day(jsonb, jsonb, jsonb, timestamptz) to authenticated;
grant execute on function public.check_change(jsonb, timestamptz, timestamptz) to authenticated;
grant execute on function public.server_time() to authenticated;

-- Tells a person's other devices about changes. Row level security applies, so
-- each person only hears about their own rows.
alter publication supabase_realtime
  add table public.profiles, public.areas, public.blocks, public.recordings, public.blank_times;
