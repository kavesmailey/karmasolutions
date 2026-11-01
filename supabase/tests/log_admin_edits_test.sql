-- Test: admin edits are logged. Rolled back at the end.
begin;

insert into auth.users (id, phone) values
  ('c3000000-0000-0000-0000-000000000001', '989120000061');
insert into auth.users (id, email) values
  ('c3000000-0000-0000-0000-000000000008', 'editor-adm@example.com'),
  ('c3000000-0000-0000-0000-000000000009', 'admin-adm@example.com');
insert into public.user_roles (user_id, role) values
  ('c3000000-0000-0000-0000-000000000008', 'editor'),
  ('c3000000-0000-0000-0000-000000000009', 'admin');

do $$
declare
  v_cat uuid := (select id from public.categories order by id limit 1);
  vendor uuid := 'c3000000-0000-0000-0000-000000000001';
  editor_id uuid := 'c3000000-0000-0000-0000-000000000008';
  admin_id uuid := 'c3000000-0000-0000-0000-000000000009';
  v1 uuid;
  b1 uuid;
  n bigint;
  r record;
  locs jsonb := '[{"kind":"head_office","address":"a","phone":"021"}]';
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor::text, true);
  set local role authenticated;
  v1 := public.register_supplier(
    '{"name":"T-adm","national_id":"33333333331"}'::jsonb, locs, '[]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_name_en', 'Adm Brand', 'category_id', v_cat)),
    'adm@example.com');
  reset role;
  select brand_id into b1 from public.supplier_offerings where supplier_id = v1;

  -- admin edits: rename + add a contact
  perform set_config('request.jwt.claims',
    json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  set local role authenticated;
  perform public.update_supplier_with_details(
    v1,
    '{"name":"T-adm renamed","national_id":"33333333331"}'::jsonb,
    locs,
    '[{"role":"ceo","full_name":"Chief","phone":"0912"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b1, 'category_id', v_cat)),
    null);
  reset role;

  select * into r from public.supplier_change_log where supplier_id = v1 and event = 'admin_edit';
  raise notice '% admin edit logged (actor %, field %, added contacts %)',
    case when r.actor_id = admin_id
          and r.changes->'fields'->0->>'field' = 'name'
          and r.changes->'fields'->0->>'after' = 'T-adm renamed'
          and jsonb_array_length(r.changes->'added'->'contacts') = 1 then 'OK  ' else 'FAIL' end,
    r.actor_email, r.changes->'fields'->0->>'field',
    jsonb_array_length(r.changes->'added'->'contacts');

  -- admin saves without changing anything: no new row
  select count(*) into n from public.supplier_change_log where supplier_id = v1;
  set local role authenticated;
  perform public.update_supplier_with_details(
    v1,
    '{"name":"T-adm renamed","national_id":"33333333331"}'::jsonb,
    locs,
    '[{"role":"ceo","full_name":"Chief","phone":"0912"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b1, 'category_id', v_cat)),
    null);
  reset role;
  raise notice '% admin save without changes writes no row',
    case when (select count(*) from public.supplier_change_log where supplier_id = v1) = n then 'OK  ' else 'FAIL' end;

  -- the editor still cannot call it
  perform set_config('request.jwt.claims',
    json_build_object('sub', editor_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  set local role authenticated;
  begin
    perform public.update_supplier_with_details(v1, '{"name":"X"}'::jsonb);
    raise notice 'FAIL editor edited a supplier';
  exception when sqlstate '42501' then
    raise notice 'OK   editor still blocked';
  end;

  -- and neither can the vendor
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor::text, true);
  begin
    perform public.update_supplier_with_details(v1, '{"name":"X"}'::jsonb);
    raise notice 'FAIL vendor used the admin edit function';
  exception when sqlstate '42501' then
    raise notice 'OK   vendor blocked from the admin edit function';
  end;
  reset role;

  select name into r from public.suppliers where id = v1;
  raise notice '% blocked calls changed nothing (name %)',
    case when r.name = 'T-adm renamed' then 'OK  ' else 'FAIL' end, r.name;
end $$;

rollback;
