-- Test for update_my_supplier. Rolled back at the end.
-- (Sequences such as the VND counter are not rolled back.)
begin;

insert into auth.users (id, phone) values
  ('e0000000-0000-0000-0000-000000000001', '989120000021'),
  ('e0000000-0000-0000-0000-000000000002', '989120000022');

-- a throw-away admin so the notification checks always have a recipient
insert into auth.users (id, email) values
  ('e0000000-0000-0000-0000-000000000009', 'admin-test@example.com');
insert into public.user_roles (user_id, role) values
  ('e0000000-0000-0000-0000-000000000009', 'admin');

do $$
declare
  v_cat uuid := (select id from public.categories order by id limit 1);
  v1 uuid;
  b1 uuid;
  b2 uuid;
  r record;
  n bigint;
  n2 bigint;
  locs jsonb := '[{"kind":"head_office","address":"addr1","phone":"021"}]';
begin
  if v_cat is null then
    raise exception 'test needs at least one row in categories';
  end if;

  -- vendor 1 registers (description left empty on purpose)
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'e0000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'e0000000-0000-0000-0000-000000000001', true);
  set local role authenticated;

  v1 := public.register_supplier(
    '{"name":"T-u1","national_id":"77777777771"}'::jsonb,
    locs,
    '[{"role":"ceo","full_name":"A"}]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'brand_name_fa', E'برند اول', 'brand_name_en', 'Brand One',
      'category_id', v_cat)),
    'u1@example.com');

  select brand_id into b1 from public.supplier_offerings where supplier_id = v1;

  -- T1: empty fields can be filled
  perform public.update_my_supplier(
    '{"description":"desc1","website":"w1","activity_types":["supply"]}'::jsonb,
    locs, '[{"role":"ceo","full_name":"A"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b1, 'category_id', v_cat)));
  select description, website, activity_types into r from public.suppliers where id = v1;
  raise notice '% empty fields were filled',
    case when r.description = 'desc1' and r.website = 'w1' and r.activity_types = array['supply'] then 'OK  ' else 'FAIL' end;

  -- T2: filled fields are not overwritten; T3: name/national_id ignored
  perform public.update_my_supplier(
    '{"name":"HACK","national_id":"99999999999","description":"other"}'::jsonb,
    locs, '[{"role":"ceo","full_name":"A2"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b1, 'category_id', v_cat)));
  select name, national_id, description into r from public.suppliers where id = v1;
  raise notice '% filled description kept',
    case when r.description = 'desc1' then 'OK  ' else 'FAIL' end;
  raise notice '% name and national id unchanged',
    case when r.name = 'T-u1' and r.national_id = '77777777771' then 'OK  ' else 'FAIL' end;

  -- T4: identical call = no changes
  begin
    perform public.update_my_supplier(
      '{"description":"other"}'::jsonb,
      locs, '[{"role":"ceo","full_name":"A2"}]'::jsonb,
      jsonb_build_array(jsonb_build_object('brand_id', b1, 'category_id', v_cat)));
    raise notice 'FAIL identical edit was accepted';
  exception when sqlstate 'P0011' then
    raise notice 'OK   edit without changes rejected';
  end;

  -- T8: replace the brand with a brand-new one
  perform public.update_my_supplier(
    '{}'::jsonb, locs, '[{"role":"ceo","full_name":"A2"}]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'brand_name_fa', E'برند دوم', 'brand_name_en', 'Brand Two',
      'category_id', v_cat)));
  select count(*), min(brand_id::text)::uuid into n, b2 from public.supplier_offerings where supplier_id = v1;
  raise notice '% offerings replaced by the new brand (rows %, brand changed %)',
    case when n = 1 and b2 <> b1 then 'OK  ' else 'FAIL' end, n, (b2 <> b1);

  -- T5: published -> pending_review after a real edit
  reset role;
  update public.suppliers set status = 'published' where id = v1;
  set local role authenticated;
  perform public.update_my_supplier(
    '{}'::jsonb, locs, '[{"role":"ceo","full_name":"A3"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b2, 'category_id', v_cat)));
  select status into r from public.suppliers where id = v1;
  raise notice '% published company went back to pending_review (%)',
    case when r.status = 'pending_review' then 'OK  ' else 'FAIL' end, r.status;

  -- N1: every admin got one unread "updated" notice
  -- (counted as the database owner: a vendor cannot see these rows)
  reset role;
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'updated' and read_at is null;
  select count(*) into n2 from public.user_roles where role = 'admin';
  raise notice '% each admin got one unread updated notice (% of % admins)',
    case when n = n2 and n2 > 0 then 'OK  ' else 'FAIL' end, n, n2;
  set local role authenticated;

  -- N2: a second edit while still pending creates no second notice
  perform public.update_my_supplier(
    '{}'::jsonb, locs, '[{"role":"ceo","full_name":"A3b"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b2, 'category_id', v_cat)));
  reset role;
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'updated' and read_at is null;
  raise notice '% repeated edit did not add notices (% unread)',
    case when n = n2 and n2 > 0 then 'OK  ' else 'FAIL' end, n;
  set local role authenticated;

  -- T6: rejected -> pending_review, reason cleared
  reset role;
  update public.suppliers set status = 'rejected', rejection_reason = 'bad' where id = v1;

  -- N3: the admin decision marked the "updated" notices as read
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'updated' and read_at is null;
  select count(*) into n2 from public.notifications
   where supplier_id = v1 and type = 'updated' and read_at is not null;
  raise notice '% decision marked updated notices as read (% unread left, % read)',
    case when n = 0 and n2 > 0 then 'OK  ' else 'FAIL' end, n, n2;
  select count(*) into n2 from public.user_roles where role = 'admin';
  set local role authenticated;
  perform public.update_my_supplier(
    '{}'::jsonb, locs, '[{"role":"ceo","full_name":"A4"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b2, 'category_id', v_cat)));
  select status, rejection_reason into r from public.suppliers where id = v1;
  raise notice '% rejected company resubmitted, reason cleared (% / %)',
    case when r.status = 'pending_review' and r.rejection_reason is null then 'OK  ' else 'FAIL' end, r.status, r.rejection_reason;

  -- N4: a new notice exists again after the resubmission
  reset role;
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'updated' and read_at is null;
  raise notice '% resubmission notified admins again (% unread)',
    case when n = n2 and n2 > 0 then 'OK  ' else 'FAIL' end, n;
  set local role authenticated;

  -- N5: needs_revision reason in status_reason is cleared on resubmission
  reset role;
  update public.suppliers set status = 'needs_revision', status_reason = 'fix it' where id = v1;
  set local role authenticated;
  perform public.update_my_supplier(
    '{}'::jsonb, locs, '[{"role":"ceo","full_name":"A4b"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b2, 'category_id', v_cat)));
  select status, status_reason into r from public.suppliers where id = v1;
  raise notice '% needs_revision resubmitted, status_reason cleared (% / %)',
    case when r.status = 'pending_review' and r.status_reason is null then 'OK  ' else 'FAIL' end, r.status, r.status_reason;

  -- T7: inactive company cannot be edited
  reset role;
  update public.suppliers set status = 'inactive', status_reason = 'x' where id = v1;
  set local role authenticated;
  begin
    perform public.update_my_supplier(
      '{}'::jsonb, locs, '[{"role":"ceo","full_name":"A5"}]'::jsonb,
      jsonb_build_array(jsonb_build_object('brand_id', b2, 'category_id', v_cat)));
    raise notice 'FAIL inactive company was edited';
  exception when sqlstate 'P0010' then
    raise notice 'OK   inactive company cannot be edited';
  end;
  select status into r from public.suppliers where id = v1;
  raise notice '% inactive status untouched (%)',
    case when r.status = 'inactive' then 'OK  ' else 'FAIL' end, r.status;

  -- T9: vendor without a company
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'e0000000-0000-0000-0000-000000000002', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'e0000000-0000-0000-0000-000000000002', true);
  begin
    perform public.update_my_supplier('{}'::jsonb, locs, '[]'::jsonb,
      jsonb_build_array(jsonb_build_object('brand_id', b2, 'category_id', v_cat)));
    raise notice 'FAIL unregistered vendor could edit';
  exception when sqlstate 'P0009' then
    raise notice 'OK   vendor without a company rejected';
  end;

  -- T10: the snapshot helper is not callable by vendors
  begin
    perform public.supplier_snapshot(v1);
    raise notice 'FAIL vendor called supplier_snapshot';
  exception when insufficient_privilege then
    raise notice 'OK   vendor cannot call supplier_snapshot';
  end;

  -- T11: anon cannot call the function
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
  begin
    perform public.update_my_supplier('{}'::jsonb, locs, '[]'::jsonb, '[]'::jsonb);
    raise notice 'FAIL anon called update_my_supplier';
  exception when insufficient_privilege then
    raise notice 'OK   anon blocked';
  end;
  reset role;
end $$;

rollback;
