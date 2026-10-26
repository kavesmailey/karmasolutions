-- Self-registration of a supplier company by a vendor account.
--
-- SECURITY DEFINER because vendors have no insert rights on the tables.
-- Safety rules enforced inside the function:
--   * caller must have the role 'vendor' (never admin/editor/viewer/anon)
--   * one company per account (otherwise error 'already_registered', P0003)
--   * the login phone is NOT supplied by the caller: it is taken from the
--     caller's own authenticated phone (auth.users.phone), so nobody can
--     register a company under someone else's number
--   * status is set by the existing suppliers_set_initial_status trigger
--     (new suppliers start as pending_review) and admins get the usual
--     notification trigger.
-- Input keys are the same as create_supplier_with_details.

create or replace function public.register_supplier(
  p_supplier  jsonb,
  p_locations jsonb default '[]'::jsonb,
  p_contacts  jsonb default '[]'::jsonb,
  p_offerings jsonb default '[]'::jsonb,
  p_email     text  default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid         uuid := auth.uid();
  v_id          uuid;
  v_phone       text;
  v_login_phone text;
begin
  if v_uid is null or public.get_my_role() is distinct from 'vendor' then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if public.get_my_supplier_id() is not null then
    raise exception 'already_registered' using errcode = 'P0003';
  end if;

  select u.phone into v_phone from auth.users u where u.id = v_uid;
  if v_phone ~ '^98[0-9]{10}$' then
    v_login_phone := '0' || substr(v_phone, 3);
  else
    raise exception 'invalid_phone' using errcode = 'P0004';
  end if;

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
    v_uid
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

  insert into public.supplier_logins (supplier_id, login_phone, login_email, auth_user_id)
  values (v_id, v_login_phone, nullif(btrim(p_email), ''), v_uid);

  return v_id;
end;
$$;

revoke all on function public.register_supplier(jsonb, jsonb, jsonb, jsonb, text)
  from public, anon;
grant execute on function public.register_supplier(jsonb, jsonb, jsonb, jsonb, text)
  to authenticated;
