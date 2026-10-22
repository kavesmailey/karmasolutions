-- Admin-only edit of a supplier. Replaces locations, contacts and offerings
-- in the same transaction. Status and vendor_id are never touched here.

create function public.update_supplier_with_details(
  p_id uuid,
  p_supplier jsonb,
  p_locations jsonb default '[]'::jsonb,
  p_contacts jsonb default '[]'::jsonb,
  p_offerings jsonb default '[]'::jsonb,
  p_login jsonb default null
)
returns void
language plpgsql
set search_path to ''
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'only admin can edit suppliers' using errcode = '42501';
  end if;

  update public.suppliers set
    name = btrim(p_supplier->>'name'),
    description = nullif(btrim(p_supplier->>'description'), ''),
    email = nullif(btrim(p_supplier->>'email'), ''),
    website = nullif(btrim(p_supplier->>'website'), ''),
    activity_types = array(select jsonb_array_elements_text(coalesce(p_supplier->'activity_types', '[]'::jsonb))),
    registration_number = nullif(btrim(p_supplier->>'registration_number'), ''),
    registration_year = nullif(btrim(p_supplier->>'registration_year'), '')::smallint,
    national_id = nullif(btrim(p_supplier->>'national_id'), '')
  where id = p_id;

  if not found then
    raise exception 'supplier not found' using errcode = 'P0002';
  end if;

  delete from public.supplier_locations where supplier_id = p_id;
  insert into public.supplier_locations (supplier_id, kind, address, phone, created_at)
  select p_id, x->>'kind', nullif(btrim(x->>'address'), ''), nullif(btrim(x->>'phone'), ''),
         now() + n * interval '1 millisecond'
  from jsonb_array_elements(coalesce(p_locations, '[]'::jsonb)) with ordinality as t(x, n);

  delete from public.supplier_contacts where supplier_id = p_id;
  insert into public.supplier_contacts (supplier_id, role, full_name, phone, created_at)
  select p_id, x->>'role', btrim(x->>'full_name'), nullif(btrim(x->>'phone'), ''),
         now() + n * interval '1 millisecond'
  from jsonb_array_elements(coalesce(p_contacts, '[]'::jsonb)) with ordinality as t(x, n);

  delete from public.supplier_offerings where supplier_id = p_id;
  insert into public.supplier_offerings (supplier_id, brand_id, category_id, created_at)
  select p_id, (x->>'brand_id')::uuid, (x->>'category_id')::uuid,
         now() + n * interval '1 millisecond'
  from jsonb_array_elements(coalesce(p_offerings, '[]'::jsonb)) with ordinality as t(x, n);

  if p_login is not null and p_login <> '{}'::jsonb then
    insert into public.supplier_logins (supplier_id, login_phone, login_email)
    values (
      p_id,
      nullif(btrim(p_login->>'phone'), ''),
      nullif(btrim(p_login->>'email'), '')
    )
    on conflict (supplier_id) do update
      set login_phone = excluded.login_phone,
          login_email = excluded.login_email;
  end if;
end;
$$;

revoke all on function public.update_supplier_with_details(uuid, jsonb, jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.update_supplier_with_details(uuid, jsonb, jsonb, jsonb, jsonb, jsonb) to authenticated;
