begin;

create table public.notification_preferences (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  preferences jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint notification_preferences_user_id_key unique (user_id),
  constraint notification_preferences_preferences_object
    check (jsonb_typeof(preferences) = 'object')
);

create function public.set_notification_preferences_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger notification_preferences_set_updated_at
before update on public.notification_preferences
for each row
execute function public.set_notification_preferences_updated_at();

create function public.create_notification_preferences_for_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role = 'admin' then
    insert into public.notification_preferences (user_id, preferences)
    values (
      new.user_id,
      jsonb_build_object(
        'new_booking_requests', true,
        'owner_account_pending_approval', true,
        'maintenance_due_reminders', true,
        'weekly_report_summary', false
      )
    )
    on conflict (user_id) do nothing;
  elsif new.role = 'staff' then
    insert into public.notification_preferences (user_id, preferences)
    values (
      new.user_id,
      jsonb_build_object(
        'new_booking_requests', true,
        'repair_job_updates', true,
        'maintenance_due_reminders', true,
        'assigned_maintenance_reminders', true
      )
    )
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

create trigger profiles_create_notification_preferences
 after insert on public.profiles
 for each row
 execute function public.create_notification_preferences_for_profile();

insert into public.notification_preferences (user_id, preferences)
select
  p.user_id,
  case p.role
    when 'admin' then jsonb_build_object(
      'new_booking_requests', true,
      'owner_account_pending_approval', true,
      'maintenance_due_reminders', true,
      'weekly_report_summary', false
    )
    when 'staff' then jsonb_build_object(
      'new_booking_requests', true,
      'repair_job_updates', true,
      'maintenance_due_reminders', true,
      'assigned_maintenance_reminders', true
    )
  end
from public.profiles as p
where p.role in ('admin', 'staff')
on conflict (user_id) do nothing;

alter table public.notification_preferences enable row level security;

grant select, insert, update
on public.notification_preferences
to authenticated;

create policy notification_preferences_select_own_admin_staff
on public.notification_preferences
for select
to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.profiles as p
    where p.user_id = (select auth.uid())
      and p.role in ('admin', 'staff')
  )
);

create policy notification_preferences_insert_own_admin_staff
on public.notification_preferences
for insert
to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.profiles as p
    where p.user_id = (select auth.uid())
      and p.role in ('admin', 'staff')
  )
);

create policy notification_preferences_update_own_admin_staff
on public.notification_preferences
for update
to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.profiles as p
    where p.user_id = (select auth.uid())
      and p.role in ('admin', 'staff')
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1
    from public.profiles as p
    where p.user_id = (select auth.uid())
      and p.role in ('admin', 'staff')
  )
);

commit;
