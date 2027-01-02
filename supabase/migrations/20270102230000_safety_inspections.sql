begin;

create table public.safety_inspections (
  id uuid primary key default gen_random_uuid(),
  vessel_id uuid not null references public.vessels(id) on delete restrict,
  inspection_date date not null,
  inspector text not null check (length(trim(inspector)) > 0),
  checklist jsonb not null,
  notes text not null default '',
  status text not null check (status in ('Passed', 'Failed', 'Overdue')),
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  constraint safety_inspections_checklist_shape
    check (
      case
        when jsonb_typeof(checklist) = 'array'
          then jsonb_array_length(checklist) = 5
        else false
      end
    )
);

create index safety_inspections_date_created_idx
  on public.safety_inspections (inspection_date desc, created_at desc);

alter table public.safety_inspections enable row level security;

grant select, insert on public.safety_inspections to authenticated;

create policy safety_inspections_select_admin_staff
  on public.safety_inspections
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.profiles
      where user_id = (select auth.uid())
        and role in ('admin', 'staff')
    )
  );

create policy safety_inspections_insert_admin_staff
  on public.safety_inspections
  for insert
  to authenticated
  with check (
    created_by = (select auth.uid())
    and exists (
      select 1
      from public.profiles
      where user_id = (select auth.uid())
        and role in ('admin', 'staff')
    )
  );

commit;
