-- WTM / What's the Move?
-- Run this file in Supabase Dashboard -> SQL Editor.
-- It is safe to run more than once: policies, functions, and the cleanup job are reconciled.

-- -----------------------------------------------------------------------------
-- Events shown throughout the app
-- -----------------------------------------------------------------------------

create table if not exists public.events (
  id bigint generated always as identity primary key,
  title text not null,
  description text,
  category text not null,
  venue text,
  address text,
  city text not null default 'Rexburg',
  state text not null default 'ID',
  starts_at timestamptz not null,
  ends_at timestamptz,
  price numeric(10, 2) not null default 0 check (price >= 0),
  image_url text,
  image_theme text not null default 'sunset',
  latitude double precision,
  longitude double precision,
  schedule_type text not null default 'one_time',
  recurrence_frequency text,
  recurrence_days smallint[] not null default '{}',
  recurrence_day_of_month smallint,
  recurrence_month smallint,
  availability_start date,
  availability_end date,
  open_time time,
  close_time time,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint events_title_starts_at_key unique (title, starts_at),
  constraint events_end_after_start_check check (ends_at is null or ends_at >= starts_at)
);

-- Reconcile tables created by an earlier version of this script.
alter table public.events add column if not exists ends_at timestamptz;
alter table public.events add column if not exists image_url text;
alter table public.events add column if not exists image_theme text not null default 'sunset';
alter table public.events add column if not exists created_by uuid references auth.users(id) on delete set null;
alter table public.events add column if not exists schedule_type text not null default 'one_time';
alter table public.events add column if not exists recurrence_frequency text;
alter table public.events add column if not exists recurrence_days smallint[] not null default '{}';
alter table public.events add column if not exists recurrence_day_of_month smallint;
alter table public.events add column if not exists recurrence_month smallint;
alter table public.events add column if not exists availability_start date;
alter table public.events add column if not exists availability_end date;
alter table public.events add column if not exists open_time time;
alter table public.events add column if not exists close_time time;


do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'events_title_starts_at_key'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_title_starts_at_key unique (title, starts_at);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_end_after_start_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_end_after_start_check
      check (ends_at is null or ends_at >= starts_at);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_schedule_type_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_schedule_type_check
      check (schedule_type in ('one_time', 'ongoing', 'recurring'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_recurrence_frequency_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_recurrence_frequency_check
      check (recurrence_frequency is null or recurrence_frequency in ('week', 'month', 'year'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conname = 'events_availability_window_check'
      and conrelid = 'public.events'::regclass
  ) then
    alter table public.events
      add constraint events_availability_window_check
      check (availability_end is null or availability_start is null or availability_end >= availability_start);
  end if;
end;
$$;

create index if not exists events_starts_at_idx on public.events (starts_at);
create index if not exists events_category_idx on public.events (category);
create index if not exists events_created_by_idx on public.events (created_by);
create index if not exists events_schedule_type_idx on public.events (schedule_type);

-- Private profile data associated with a Supabase Auth user.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  display_name text,
  city text not null default 'Rexburg',
  state text not null default 'ID',
  avatar_url text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists is_admin boolean not null default false;

-- Create a profile automatically when a user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  -- Leave username null until the user explicitly claims one. This prevents
  -- duplicate usernames in metadata from blocking Auth user creation.
  insert into public.profiles (id, display_name)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'display_name', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', '')
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Return the current user's admin flag without exposing profile rows broadly.
create or replace function public.current_user_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select profiles.is_admin from public.profiles where profiles.id = auth.uid()),
    false
  );
$$;

revoke all on function public.current_user_is_admin() from public;
grant execute on function public.current_user_is_admin() to authenticated;

-- Events a user wants to remember.
create table if not exists public.saved_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id bigint not null references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

-- Events a user plans to attend.
create table if not exists public.event_attendance (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id bigint not null references public.events(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, event_id)
);

create index if not exists saved_events_event_id_idx on public.saved_events (event_id);
create index if not exists event_attendance_event_id_idx on public.event_attendance (event_id);

-- Events are intentionally not seeded. Add them through the administrator UI.

-- Delete one-time events once their end time has been more than 30 days in
-- the past. Ongoing events use their availability end date, while recurring
-- events are retained until their optional recurrence end date.
create or replace function public.delete_expired_events()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from public.saved_events
  where event_id in (
    select id
    from public.events
    where (
      (schedule_type = 'one_time' and coalesce(ends_at, starts_at) < now() - interval '30 days')
      or (schedule_type = 'ongoing' and availability_end is not null and availability_end < current_date - 30)
      or (schedule_type = 'recurring' and ends_at is not null and ends_at < now() - interval '30 days')
    )
  );

  delete from public.event_attendance
  where event_id in (
    select id
    from public.events
    where (
      (schedule_type = 'one_time' and coalesce(ends_at, starts_at) < now() - interval '30 days')
      or (schedule_type = 'ongoing' and availability_end is not null and availability_end < current_date - 30)
      or (schedule_type = 'recurring' and ends_at is not null and ends_at < now() - interval '30 days')
    )
  );

  delete from public.events
  where (
    schedule_type = 'one_time'
    and coalesce(ends_at, starts_at) < now() - interval '30 days'
  )
  or (
    schedule_type = 'ongoing'
    and availability_end is not null
    and availability_end < current_date - 30
  )
  or (
    schedule_type = 'recurring'
    and ends_at is not null
    and ends_at < now() - interval '30 days'
  );

  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.delete_expired_events() from public;

-- Schedule the cleanup once per day when Supabase Cron is enabled.
-- The guard keeps this schema safe to run before pg_cron is installed.
do $schedule_cleanup$
declare
  existing_job record;
  unscheduled boolean;
  scheduled_job bigint;
begin
  if to_regclass('cron.job') is null then
    raise notice 'pg_cron is not enabled; enable it in Supabase before scheduling event cleanup.';
    return;
  end if;

  for existing_job in execute $job_lookup$
    select jobid
    from cron.job
    where jobname = 'wtm-delete-expired-events'
  $job_lookup$
  loop
    execute format('select cron.unschedule(%s)', existing_job.jobid) into unscheduled;
  end loop;

  execute $job_schedule$
    select cron.schedule(
      'wtm-delete-expired-events',
      '0 3 * * *',
      'select public.delete_expired_events();'
    )
  $job_schedule$ into scheduled_job;
end;
$schedule_cleanup$;

-- -----------------------------------------------------------------------------
-- Row-level security
-- -----------------------------------------------------------------------------

alter table public.events enable row level security;
alter table public.profiles enable row level security;
alter table public.saved_events enable row level security;
alter table public.event_attendance enable row level security;

drop policy if exists "Anyone can view events" on public.events;
create policy "Anyone can view events"
  on public.events for select
  to anon, authenticated
  using (true);

drop policy if exists "Users can view their own profile" on public.profiles;
create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "Users can create their own profile" on public.profiles;
create policy "Users can create their own profile"
  on public.profiles for insert
  to authenticated
  with check (
    (select auth.uid()) = id
    and is_admin = (select public.current_user_is_admin())
  );

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and is_admin = (select public.current_user_is_admin())
  );

drop policy if exists "Admins can create events" on public.events;
create policy "Admins can create events"
  on public.events for insert
  to authenticated
  with check (
    (select public.current_user_is_admin())
    and created_by = (select auth.uid())
  );

drop policy if exists "Admins can update events" on public.events;
drop policy if exists "Admins can update their events" on public.events;
create policy "Admins can update their events"
  on public.events for update
  to authenticated
  using (
    (select public.current_user_is_admin())
    and created_by = (select auth.uid())
  )
  with check (
    (select public.current_user_is_admin())
    and created_by = (select auth.uid())
  );

drop policy if exists "Admins can delete events" on public.events;
drop policy if exists "Admins can delete their events" on public.events;
create policy "Admins can delete their events"
  on public.events for delete
  to authenticated
  using (
    (select public.current_user_is_admin())
    and created_by = (select auth.uid())
  );

drop policy if exists "Users can view their own saved events" on public.saved_events;
create policy "Users can view their own saved events"
  on public.saved_events for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can save their own events" on public.saved_events;
create policy "Users can save their own events"
  on public.saved_events for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their own saved events" on public.saved_events;
create policy "Users can remove their own saved events"
  on public.saved_events for delete
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can view their own attendance" on public.event_attendance;
create policy "Users can view their own attendance"
  on public.event_attendance for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can mark their own attendance" on public.event_attendance;
create policy "Users can mark their own attendance"
  on public.event_attendance for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can remove their own attendance" on public.event_attendance;
create policy "Users can remove their own attendance"
  on public.event_attendance for delete
  to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.events to anon, authenticated;
grant insert, update, delete on public.events to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, delete on public.saved_events to authenticated;
grant select, insert, delete on public.event_attendance to authenticated;
