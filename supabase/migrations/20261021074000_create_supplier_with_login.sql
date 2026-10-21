-- Adds the supplier login (mobile + email) to the atomic create function.
-- The signature changes, so the old function is dropped first.

drop function public.create_supplier_with_details(jsonb, jsonb, jsonb, jsonb);

create function public.create_supplier_with_details(
  p_supplier jsonb,
  p_locations jsonb default '[]'::jsonb,
  p_contacts jsonb default '[]'::jsonb,
  p_offerings jsonb default '[]'::jsonb,
  p_login jsonb default null
)
returns uuid
language plpgsql
set search_path to ''
as $$
declare
  v_id uuid;
begin
  insert into public.suppliers (
    name, description, email, website, activity_types,
    registration_number, registration_year, national_id, created_by
  )
  values (
    btrim(p_supplier->>'name'),
    nullif(btrim(p_supplier->>'description'), ''),
    nullif(btrim(p_supplier->>'email'), ''),
    nullif(btrim(p_supplier->>'website'), ''),
    array(select jsonb_array_elements_text(coalesce(p_supplier->'activity_types', '[]'::jsonb))),
    nullif(btrim(p_supplier->>'registration_number'), ''),
    nullif(btrim(p_supplier->>'registration_year'), '')::smallint,
    nullif(btrim(p_supplier->>'national_id'), ''),
    auth.uid()
  )
  returning id into v_id;

  insert into public.supplier_locations (supplier_id, kind, address, phone)
  select v_id, x->>'kind', nullif(btrim(x->>'address'), ''), nullif(btrim(x->>'phone'), '')
  from jsonb_array_elements(coalesce(p_locations, '[]'::jsonb)) as x;

  insert into public.supplier_contacts (supplier_id, role, full_name, phone)
  select v_id, x->>'role', btrim(x->>'full_name'), nullif(btrim(x->>'phone'), '')
  from jsonb_array_elements(coalesce(p_contacts, '[]'::jsonb)) as x;

  insert into public.supplier_offerings (supplier_id, brand_id, category_id)
  select v_id, (x->>'brand_id')::uuid, (x->>'category_id')::uuid
  from jsonb_array_elements(coalesce(p_offerings, '[]'::jsonb)) as x;

  if p_login is not null and p_login <> '{}'::jsonb then
    insert into public.supplier_logins (supplier_id, login_phone, login_email)
    values (
      v_id,
      nullif(btrim(p_login->>'phone'), ''),
      nullif(btrim(p_login->>'email'), '')
    );
  end if;

  return v_id;
end;
$$;

revoke all on function public.create_supplier_with_details(jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.create_supplier_with_details(jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
