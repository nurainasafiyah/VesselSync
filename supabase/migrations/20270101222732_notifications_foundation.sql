begin;

create table public.notifications (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  event_type text not null,
  title text not null,
  body text not null,
  entity_type text,
  entity_id uuid,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  dedupe_key text not null,
  constraint notifications_pkey primary key (id),
  constraint notifications_user_dedupe_key_key unique (user_id, dedupe_key)
);

create index notifications_user_created_at_idx
  on public.notifications (user_id, created_at desc);

create index notifications_unread_user_created_at_idx
  on public.notifications (user_id, created_at desc)
  where read_at is null;

alter table public.notifications enable row level security;

revoke all privileges on table public.notifications
  from public, anon, authenticated, service_role;

grant select on table public.notifications to authenticated;
grant insert on table public.notifications to service_role;

create policy notifications_select_own
  on public.notifications
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create function public.mark_notification_read(p_notification_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  update public.notifications
  set read_at = now()
  where id = p_notification_id
    and user_id = v_user_id
    and read_at is null;

  return found;
end;
$$;

create function public.mark_all_notifications_read()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_updated_count bigint;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  update public.notifications
  set read_at = now()
  where user_id = v_user_id
    and read_at is null;

  get diagnostics v_updated_count = row_count;
  return v_updated_count;
end;
$$;

revoke all privileges on function public.mark_notification_read(uuid)
  from public, anon, authenticated;
revoke all privileges on function public.mark_all_notifications_read()
  from public, anon, authenticated;

grant execute on function public.mark_notification_read(uuid) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;

commit;
