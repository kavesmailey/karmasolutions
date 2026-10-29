-- Brands created safely by vendors during self-registration.
--
-- Vendors still have NO write access to public.brands. Brands are created
-- only inside register_supplier (SECURITY DEFINER) through
-- resolve_or_create_brand, which first looks for an existing brand whose name
-- is identical after normalisation (same rules as normalizeBrandName /
-- brandSearchKey in the app) and only inserts when none exists.
-- A unique index on the same key stops duplicates from every other path too.

-- 1) normalisation helpers (immutable, usable in indexes)
create or replace function public.normalize_brand_name(v text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select replace(replace(
    btrim(regexp_replace(coalesce(v, ''), '\s+', ' ', 'g')),
    E'ي', E'ی'),   -- Arabic yeh -> Persian yeh
    E'ك', E'ک')    -- Arabic kaf -> Persian kaf
$$;

create or replace function public.brand_key(v text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(replace(public.normalize_brand_name(v), E'‌', ''))
$$;

-- 2) no duplicate brands, whoever inserts them
create unique index brands_name_fa_norm_key
  on public.brands (public.brand_key(name_fa))
  where name_fa is not null and btrim(name_fa) <> '';

create unique index brands_name_en_norm_key
  on public.brands (public.brand_key(name_en))
  where name_en is not null and btrim(name_en) <> '';

-- 3) find or create a brand (not callable by API roles; only by definer functions)
create or replace function public.resolve_or_create_brand(
  p_name_fa text,
  p_name_en text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fa text := public.normalize_brand_name(p_name_fa);
  v_en text := public.normalize_brand_name(p_name_en);
  v_id uuid;
begin
  if v_fa = '' and v_en = '' then
    raise exception 'brand_name_required' using errcode = 'P0005';
  end if;

  if char_length(v_fa) > 100 or char_length(v_en) > 100 then
    raise exception 'brand_name_too_long' using errcode = 'P0006';
  end if;

  select b.id into v_id
  from public.brands b
  where (v_fa <> '' and b.name_fa is not null
         and public.brand_key(b.name_fa) = public.brand_key(v_fa))
     or (v_en <> '' and b.name_en is not null
         and public.brand_key(b.name_en) = public.brand_key(v_en))
  order by b.id
  limit 1;

  if v_id is not null then
    return v_id;
  end if;

  begin
    insert into public.brands (name_fa, name_en)
    values (nullif(v_fa, ''), nullif(v_en, ''))
    returning id into v_id;
  exception when unique_violation then
    -- someone else created it a moment ago
    select b.id into v_id
    from public.brands b
    where (v_fa <> '' and b.name_fa is not null
           and public.brand_key(b.name_fa) = public.brand_key(v_fa))
       or (v_en <> '' and b.name_en is not null
           and public.brand_key(b.name_en) = public.brand_key(v_en))
    order by b.id
    limit 1;
  end;

  return v_id;
end;
$$;

revoke all on function public.resolve_or_create_brand(text, text)
  from public, anon, authenticated;

-- 4) register_supplier now accepts offerings in two shapes:
--    {"brand_id": "...", "category_id": "..."}               existing brand
--    {"brand_name_fa": "...", "brand_name_en": "...", "category_id": "..."}  new/unknown brand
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

  if jsonb_array_length(coalesce(p_offerings, '[]'::jsonb)) > 30 then
    raise exception 'too_many_offerings' using errcode = 'P0007';
  end if;

  if (select count(*)
      from jsonb_array_elements(coalesce(p_offerings, '[]'::jsonb)) as x
      where nullif(x->>'brand_id', '') is null) > 10 then
    raise exception 'too_many_new_brands' using errcode = 'P0008';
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
  select
    v_id,
    coalesce(
      nullif(x->>'brand_id', '')::uuid,
      public.resolve_or_create_brand(x->>'brand_name_fa', x->>'brand_name_en')
    ),
    (x->>'category_id')::uuid
  from jsonb_array_elements(coalesce(p_offerings, '[]'::jsonb)) as x
  on conflict do nothing;

  insert into public.supplier_logins (supplier_id, login_phone, login_email, auth_user_id)
  values (v_id, v_login_phone, nullif(btrim(p_email), ''), v_uid);

  return v_id;
end;
$$;

revoke all on function public.register_supplier(jsonb, jsonb, jsonb, jsonb, text)
  from public, anon;
grant execute on function public.register_supplier(jsonb, jsonb, jsonb, jsonb, text)
  to authenticated;
