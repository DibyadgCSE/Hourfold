-- Projects and tasks are saved by save_day too, so one change can touch both a
-- block and its task, or a project and everything on it. The rules for a change
-- are the same as before: see the migration that first made this function.
--
-- Deleting a project also deletes its tasks. Blocks keep their recorded time and
-- lose only the project or task. Those rows are part of the answer.
drop function public.save_day(jsonb, jsonb, jsonb, timestamptz);
create function public.save_day(
  changed_blocks jsonb default '[]',
  changed_recordings jsonb default '[]',
  changed_blank_times jsonb default '[]',
  stop_running_at timestamptz default null,
  changed_projects jsonb default '[]',
  changed_tasks jsonb default '[]'
) returns jsonb language plpgsql security invoker set search_path = '' as
$$
declare
  change jsonb;
  project public.projects;
  task public.tasks;
  is_removed boolean;
  also_changed jsonb;
  saved_projects jsonb := '[]';
  saved_tasks jsonb := '[]';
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

  for change in select jsonb_array_elements(changed_projects) loop
    select p.* into project from public.projects p where p.id = (change ->> 'id')::uuid for update;
    if found then
      perform public.check_change(change, project.updated_at, project.deleted_at);
      is_removed := project.deleted_at is null and change ->> 'deleted_at' is not null;
      project := jsonb_populate_record(project, change);
      update public.projects p
      set name = project.name, deadline = project.deadline, finished_at = project.finished_at,
          deleted_at = project.deleted_at
      where p.id = project.id returning p.* into project;
      if is_removed then
        with removed as (
          update public.tasks t set deleted_at = project.deleted_at
          where t.project_id = project.id and t.deleted_at is null returning t.*
        ) select coalesce(jsonb_agg(to_jsonb(removed)), '[]') into also_changed from removed;
        saved_tasks := saved_tasks || also_changed;
        with cleared as (
          update public.blocks b set project_id = null, task_id = null
          where b.project_id = project.id and b.deleted_at is null returning b.*
        ) select coalesce(jsonb_agg(to_jsonb(cleared)), '[]') into also_changed from cleared;
        saved_blocks := saved_blocks || also_changed;
      end if;
    else
      project := jsonb_populate_record(null::public.projects, change);
      insert into public.projects as p (id, name, deadline, finished_at)
      values (project.id, project.name, project.deadline, project.finished_at)
      returning p.* into project;
    end if;
    saved_projects := saved_projects || to_jsonb(project);
  end loop;

  for change in select jsonb_array_elements(changed_tasks) loop
    select t.* into task from public.tasks t where t.id = (change ->> 'id')::uuid for update;
    if found then
      perform public.check_change(change, task.updated_at, task.deleted_at);
      is_removed := task.deleted_at is null and change ->> 'deleted_at' is not null;
      task := jsonb_populate_record(task, change);
      update public.tasks t
      set name = task.name, due_on = task.due_on, done_at = task.done_at, deleted_at = task.deleted_at
      where t.id = task.id returning t.* into task;
      if is_removed then
        with cleared as (
          update public.blocks b set task_id = null
          where b.project_id = task.project_id and b.task_id = task.id and b.deleted_at is null
          returning b.*
        ) select coalesce(jsonb_agg(to_jsonb(cleared)), '[]') into also_changed from cleared;
        saved_blocks := saved_blocks || also_changed;
      end if;
    else
      task := jsonb_populate_record(null::public.tasks, change);
      -- Refused when another device just deleted the project.
      perform 1 from public.projects p
      where p.id = task.project_id and p.deleted_at is null for share;
      if not found then raise exception 'deleted' using errcode = 'HF002'; end if;
      -- Tasks that are added together keep their order.
      insert into public.tasks as t (id, project_id, name, due_on, done_at, created_at)
      values (task.id, task.project_id, task.name, task.due_on, task.done_at, clock_timestamp())
      returning t.* into task;
    end if;
    saved_tasks := saved_tasks || to_jsonb(task);
  end loop;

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
    'projects', saved_projects, 'tasks', saved_tasks, 'blocks', saved_blocks,
    'recordings', saved_recordings, 'blank_times', saved_blank_times);
end $$;

revoke all on function public.save_day(jsonb, jsonb, jsonb, timestamptz, jsonb, jsonb) from public, anon;
grant execute on function public.save_day(jsonb, jsonb, jsonb, timestamptz, jsonb, jsonb) to authenticated;

alter publication supabase_realtime add table public.projects, public.tasks;
