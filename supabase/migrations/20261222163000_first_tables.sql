-- The first Hourfold tables. Design approved on 22 December 2026.
-- Runs on Supabase (Postgres 15 or later). auth.users is Supabase's own table of accounts.
-- Times of day are minutes after midnight: 540 is 09:00.

create table public.profiles (
  user_id        uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  day_start      smallint not null default 480,
  day_end        smallint not null default 1320,
  week_starts_on smallint not null default 1,
  time_zone      text not null default 'UTC',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint day_ends_after_it_starts check (day_start >= 0 and day_end <= 1440 and day_end > day_start),
  constraint week_starts_sat_sun_or_mon check (week_starts_on in (0, 1, 6))
);

create table public.areas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 80),
  position    integer not null default 0,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  unique (user_id, id)
);
create unique index areas_one_name_each on public.areas (user_id, lower(btrim(name)))
  where archived_at is null and deleted_at is null;

create table public.projects (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(btrim(name)) between 1 and 200),
  deadline    date,
  finished_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  unique (user_id, id)
);

create table public.tasks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  project_id uuid not null,
  name       text not null check (length(btrim(name)) between 1 and 200),
  due_on     date,
  done_at    timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, project_id, id),
  foreign key (user_id, project_id) references public.projects (user_id, id) on delete cascade
);

create table public.blocks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  name       text not null check (length(btrim(name)) between 1 and 200),
  project_id uuid,
  area_id    uuid,
  task_id    uuid,
  plan_start smallint,
  plan_end   smallint,
  skipped    boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (user_id, id),
  constraint project_or_area_not_both check (project_id is null or area_id is null),
  constraint task_needs_its_project check (task_id is null or project_id is not null),
  constraint plan_has_both_times check ((plan_start is null) = (plan_end is null)),
  constraint plan_ends_after_it_starts check (plan_start is null or (plan_start >= 0 and plan_end <= 1440 and plan_end > plan_start)),
  constraint only_a_plan_can_be_skipped check (not skipped or plan_start is not null),
  foreign key (user_id, project_id) references public.projects (user_id, id),
  foreign key (user_id, area_id) references public.areas (user_id, id) on delete set null (area_id),
  foreign key (user_id, project_id, task_id) references public.tasks (user_id, project_id, id) on delete set null (task_id)
);
create index blocks_by_day on public.blocks (user_id, day);
create index blocks_by_project on public.blocks (user_id, project_id);
create index blocks_by_task on public.blocks (user_id, task_id);

create table public.recordings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  block_id   uuid not null,
  started_at timestamptz not null,
  ended_at   timestamptz,
  time_zone  text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint stops_after_it_starts check (ended_at is null or ended_at > started_at),
  foreign key (user_id, block_id) references public.blocks (user_id, id) on delete cascade
);
create unique index one_running_timer_each on public.recordings (user_id)
  where ended_at is null and deleted_at is null;
create index recordings_by_block on public.recordings (user_id, block_id);
create index recordings_by_start on public.recordings (user_id, started_at);

create table public.blank_times (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day         date not null,
  from_minute smallint not null,
  to_minute   smallint not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  constraint blank_ends_after_it_starts check (from_minute >= 0 and to_minute <= 1440 and to_minute > from_minute)
);
create index blank_times_by_day on public.blank_times (user_id, day);

-- Removing a project for good keeps its blocks and recordings, without the project or task.
create function public.clear_project_from_blocks() returns trigger language plpgsql set search_path = '' as
$$ begin
  update public.blocks set project_id = null, task_id = null where user_id = old.user_id and project_id = old.id;
  return old;
end $$;
create trigger clear_blocks before delete on public.projects for each row execute function public.clear_project_from_blocks();

-- Keep updated_at right, and let each person reach only their own rows.
create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as
$$ begin new.updated_at := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','areas','projects','tasks','blocks','recordings','blank_times'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);
    execute format('create policy "read own" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "add own" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "change own" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;
