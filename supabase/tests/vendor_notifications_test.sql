-- Test: vendor notices for admin decisions. Rolled back at the end.
begin;

insert into auth.users (id, phone) values
  ('f0000000-0000-0000-0000-000000000001', '989120000031');
insert into auth.users (id, email) values
  ('f0000000-0000-0000-0000-000000000009', 'admin-n@example.com');

do $$
declare
  v_cat uuid := (select id from public.categories order by id limit 1);
  v1 uuid;
  b1 uuid;
  n bigint;
  n_before bigint;
  vendor uuid := 'f0000000-0000-0000-0000-000000000001';
  admin_id uuid := 'f0000000-0000-0000-0000-000000000009';
  locs jsonb := '[{"kind":"head_office","address":"a"}]';
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor::text, true);
  set local role authenticated;

  v1 := public.register_supplier(
    '{"name":"T-n1","national_id":"66666666661"}'::jsonb, locs, '[]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'brand_name_en', 'Notify Brand', 'category_id', v_cat)),
    'n1@example.com');
  select brand_id into b1 from public.supplier_offerings where supplier_id = v1;
  reset role;

  -- make the company look admin-created: created_by is the admin,
  -- the login (vendor) stays linked
  update public.suppliers set created_by = admin_id where id = v1;

  -- 1) approval goes to the vendor, not to created_by
  update public.suppliers set status = 'published' where id = v1;
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'approved' and recipient_id = vendor;
  raise notice '% approval reached the vendor (login user)',
    case when n = 1 then 'OK  ' else 'FAIL' end;
  select count(*) into n from public.notifications
   where supplier_id = v1 and recipient_id = admin_id;
  raise notice '% nothing went to created_by (% rows)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;

  -- 2) published -> needs_revision
  update public.suppliers set status = 'needs_revision', status_reason = 'fix phone' where id = v1;
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'needs_revision' and recipient_id = vendor and read_at is null;
  raise notice '% needs_revision notice created',
    case when n = 1 then 'OK  ' else 'FAIL' end;

  -- 3) needs_revision -> published = approved again
  update public.suppliers set status = 'published', status_reason = null where id = v1;
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'approved' and recipient_id = vendor;
  raise notice '% back to published notified (% approved notices)',
    case when n = 2 then 'OK  ' else 'FAIL' end, n;

  -- 4) published -> inactive
  update public.suppliers set status = 'inactive', status_reason = 'closed' where id = v1;
  select count(*) into n from public.notifications
   where supplier_id = v1 and type = 'inactive' and recipient_id = vendor and read_at is null;
  raise notice '% inactive notice created',
    case when n = 1 then 'OK  ' else 'FAIL' end;

  -- 5) writing the same status again creates nothing
  select count(*) into n_before from public.notifications where supplier_id = v1;
  update public.suppliers set status = 'inactive' where id = v1;
  select count(*) into n from public.notifications where supplier_id = v1;
  raise notice '% same status written again made no notice',
    case when n = n_before then 'OK  ' else 'FAIL' end;

  -- 6) the vendor reads own notices, not the admin's
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.notifications;
  raise notice '% vendor sees only own notices (% rows, expected 4)',
    case when n = 4 then 'OK  ' else 'FAIL' end, n;
  reset role;
end $$;

rollback;
