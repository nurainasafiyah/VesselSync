-- Sprint 2 partner feedback: vessel ownership/equipment and repair quotations.
-- Safe to apply repeatedly. Existing Sprint 1 rows retain their current fields.
alter table public.vessels
  add column if not exists owner_name text not null default 'OBM Technic',
  add column if not exists owner_contact text,
  add column if not exists equipment jsonb default '[]'::jsonb;

update public.vessels
set owner_name = 'OBM Technic'
where owner_name is null or btrim(owner_name) = '';

update public.vessels
set equipment = jsonb_build_array(
  jsonb_strip_nulls(jsonb_build_object(
    'name', nullif(btrim(engine_details), ''),
    'model_serial', nullif(btrim(serial_number), ''),
    'notes', nullif(btrim(pumps), '')
  ))
)
where (equipment is null or equipment = '[]'::jsonb)
  and (
    nullif(btrim(engine_details), '') is not null
    or nullif(btrim(serial_number), '') is not null
    or nullif(btrim(pumps), '') is not null
  );

alter table public.repairs
  add column if not exists line_items jsonb default '[]'::jsonb,
  add column if not exists subtotal numeric(12, 2),
  add column if not exists estimated_total numeric(12, 2);
