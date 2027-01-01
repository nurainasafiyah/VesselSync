begin;

create function public.create_booking_request_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    user_id,
    event_type,
    title,
    body,
    entity_type,
    entity_id,
    dedupe_key
  )
  select
    profile.user_id,
    'booking_request',
    'New booking request',
    concat(
      'Request from ',
      coalesce(nullif(btrim(new.requester_name), ''), 'a customer'),
      ' for ',
      coalesce(nullif(btrim(new.service_type::text), ''), 'a service'),
      '.'
    ),
    'booking',
    new.id,
    concat('booking:new:', new.id::text)
  from public.profiles as profile
  join public.notification_preferences as preference
    on preference.user_id = profile.user_id
  where profile.role in ('admin', 'staff')
    and preference.preferences -> 'new_booking_requests' = 'true'::jsonb
    and lower(coalesce(new.status::text, '')) = 'pending'
  on conflict (user_id, dedupe_key) do nothing;

  return new;
end;
$$;

create trigger notifications_after_booking_request_insert
after insert on public.bookings
for each row
execute function public.create_booking_request_notifications();

create function public.create_pending_owner_application_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(new.status::text, '')) <> 'pending' then
    return new;
  end if;

  insert into public.notifications (
    user_id,
    event_type,
    title,
    body,
    entity_type,
    entity_id,
    dedupe_key
  )
  select
    profile.user_id,
    'owner_application_pending',
    'Owner account pending approval',
    'A new owner application is awaiting review.',
    'owner_application',
    new.owner_id,
    concat('owner_application:pending:', new.owner_id::text)
  from public.profiles as profile
  join public.notification_preferences as preference
    on preference.user_id = profile.user_id
  where profile.role = 'admin'
    and preference.preferences -> 'owner_account_pending_approval' = 'true'::jsonb
  on conflict (user_id, dedupe_key) do nothing;

  return new;
end;
$$;

create trigger notifications_after_pending_owner_application_insert
after insert on public.owners
for each row
execute function public.create_pending_owner_application_notifications();

revoke all privileges on function public.create_booking_request_notifications()
  from public, anon, authenticated;
revoke all privileges on function public.create_pending_owner_application_notifications()
  from public, anon, authenticated;

commit;

-- Manual rollback:
-- drop trigger if exists notifications_after_pending_owner_application_insert on public.owners;
-- drop trigger if exists notifications_after_booking_request_insert on public.bookings;
-- drop function if exists public.create_pending_owner_application_notifications();
-- drop function if exists public.create_booking_request_notifications();
