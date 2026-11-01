-- Test: change log written by update_my_supplier. Rolled back at the end.
begin;

insert into auth.users (id, phone) values
  ('a1000000-0000-0000-0000-000000000001', '989120000041');
insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-000000000009', 'admin-log@example.com');
insert into public.user_roles (user_id, role) values
  ('a1000000-0000-0000-0000-000000000009', 'admin');

do $$
declare
  v_cat uuid := (select id from public.categories order by id limit 1);
  vendor uuid := 'a1000000-0000-0000-0000-000000000001';
  admin_id uuid := 'a1000000-0000-0000-0000-000000000009';
  v1 uuid;
  b1 uuid;
  n bigint;
  c jsonb;
  locs jsonb := '[{"kind":"head_office","address":"addr1","phone":"021"}]';
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor::text, true);
  set local role authenticated;

  v1 := public.register_supplier(
    '{"name":"T-log","national_id":"55555555551"}'::jsonb, locs,
    '[{"role":"ceo","full_name":"Boss"}]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'brand_name_fa', E'\u0628\u0631\u0646\u062f \u06a9\u0647\u0646\u0647',
      'brand_name_en', 'Old Brand', 'category_id', v_cat)),
    'log@example.com');
  select brand_id into b1 from public.supplier_offerings where supplier_id = v1;

  -- one real edit: fill description, add a contact, add a location,
  -- replace the brand
  perform public.update_my_supplier(
    '{"description":"we make things"}'::jsonb,
    '[{"kind":"head_office","address":"addr1","phone":"021"},{"kind":"factory","address":"fac1","phone":"031"}]'::jsonb,
    '[{"role":"ceo","full_name":"Boss"},{"role":"sales_manager","full_name":"Sam","phone":"0912"}]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'brand_name_en', 'New Brand', 'category_id', v_cat)));

  -- the vendor cannot read the log
  select count(*) into n from public.supplier_change_log;
  raise notice '% vendor cannot read the change log (% rows)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;

  -- an edit without changes writes no log row (it is rolled back)
  begin
    perform public.update_my_supplier(
      '{}'::jsonb,
      '[{"kind":"head_office","address":"addr1","phone":"021"},{"kind":"factory","address":"fac1","phone":"031"}]'::jsonb,
      '[{"role":"ceo","full_name":"Boss"},{"role":"sales_manager","full_name":"Sam","phone":"0912"}]'::jsonb,
      jsonb_build_array(jsonb_build_object(
        'brand_name_en', 'New Brand', 'category_id', v_cat)));
  exception when sqlstate 'P0011' then null;
  end;

  reset role;
  select count(*) into n from public.supplier_change_log where supplier_id = v1 and event = 'edit';
  raise notice '% exactly one log row after one real edit (% rows)',
    case when n = 1 then 'OK  ' else 'FAIL' end, n;

  select changes into c from public.supplier_change_log where supplier_id = v1 and event = 'edit';

  raise notice '% filled description recorded',
    case when jsonb_array_length(c->'fields') = 1
          and c->'fields'->0->>'field' = 'description'
          and c->'fields'->0->>'before' = ''
          and c->'fields'->0->>'after' = 'we make things' then 'OK  ' else 'FAIL' end;
  raise notice '% added location and contact recorded',
    case when jsonb_array_length(c->'added'->'locations') = 1
          and c->'added'->'locations'->0->>'address' = 'fac1'
          and jsonb_array_length(c->'added'->'contacts') = 1
          and c->'added'->'contacts'->0->>'full_name' = 'Sam' then 'OK  ' else 'FAIL' end;
  raise notice '% brand replacement recorded as added + removed',
    case when c->'added'->'offerings'->0->>'brand_en' = 'New Brand'
          and c->'removed'->'offerings'->0->>'brand_en' = 'Old Brand' then 'OK  ' else 'FAIL' end;
  raise notice '% unchanged parts are not listed',
    case when not (c->'removed' ? 'locations') and not (c->'removed' ? 'contacts')
          and not (c->'added' ? 'locations' and jsonb_array_length(c->'added'->'locations') > 1) then 'OK  ' else 'FAIL' end;

  -- the admin can read it
  perform set_config('request.jwt.claims',
    json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  set local role authenticated;
  select count(*) into n from public.supplier_change_log where supplier_id = v1 and event = 'edit';
  raise notice '% admin can read the log (% rows)',
    case when n = 1 then 'OK  ' else 'FAIL' end, n;

  -- nobody can write to it through the API
  begin
    insert into public.supplier_change_log (supplier_id, changes) values (v1, '{}');
    raise notice 'FAIL admin could insert into the log';
  exception when insufficient_privilege then
    raise notice 'OK   admin cannot write to the log directly';
  end;
  reset role;
end $$;

rollback;
