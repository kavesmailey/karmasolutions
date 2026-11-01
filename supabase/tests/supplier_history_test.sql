-- Test: 'created' and 'status' events. Rolled back at the end.
begin;

insert into auth.users (id, phone) values
  ('b2000000-0000-0000-0000-000000000001', '989120000051');
insert into auth.users (id, email) values
  ('b2000000-0000-0000-0000-000000000009', 'admin-hist@example.com');
insert into public.user_roles (user_id, role) values
  ('b2000000-0000-0000-0000-000000000009', 'admin');

do $$
declare
  v_cat uuid := (select id from public.categories order by id limit 1);
  vendor uuid := 'b2000000-0000-0000-0000-000000000001';
  admin_id uuid := 'b2000000-0000-0000-0000-000000000009';
  v1 uuid;
  b1 uuid;
  n bigint;
  r record;
  locs jsonb := '[{"kind":"head_office","address":"a"}]';
begin
  -- vendor registers
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor::text, true);
  set local role authenticated;
  v1 := public.register_supplier(
    '{"name":"T-hist","national_id":"44444444441"}'::jsonb, locs, '[]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_name_en', 'Hist Brand', 'category_id', v_cat)),
    'hist@example.com');
  select brand_id into b1 from public.supplier_offerings where supplier_id = v1;
  reset role;

  select * into r from public.supplier_change_log where supplier_id = v1 and event = 'created';
  raise notice '% created event written (actor %, status %)',
    case when r.actor_id = vendor and r.changes->>'status' = 'pending_review' then 'OK  ' else 'FAIL' end,
    r.actor_email, r.changes->>'status';

  -- admin approves
  perform set_config('request.jwt.claims',
    json_build_object('sub', admin_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  set local role authenticated;
  update public.suppliers set status = 'published' where id = v1;
  reset role;
  select * into r from public.supplier_change_log where supplier_id = v1 and event = 'status' and changes->>'to' = 'published';
  raise notice '% approval logged (% -> %, by %)',
    case when r.changes->>'from' = 'pending_review' and r.changes->>'to' = 'published'
          and r.actor_id = admin_id and not (r.changes ? 'reason') then 'OK  ' else 'FAIL' end,
    r.changes->>'from', r.changes->>'to', r.actor_email;

  -- admin asks for a revision, with a reason
  set local role authenticated;
  update public.suppliers set status = 'needs_revision', status_reason = 'fix phone' where id = v1;
  reset role;
  select * into r from public.supplier_change_log where supplier_id = v1 and event = 'status' and changes->>'to' = 'needs_revision';
  raise notice '% needs_revision logged with reason (%)',
    case when r.changes->>'to' = 'needs_revision' and r.changes->>'reason' = 'fix phone' then 'OK  ' else 'FAIL' end,
    r.changes->>'reason';

  -- the vendor fixes it: one 'edit' row, but no extra 'status' row
  select count(*) into n from public.supplier_change_log where supplier_id = v1 and event = 'status';
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor::text, true);
  set local role authenticated;
  perform public.update_my_supplier('{}'::jsonb, locs,
    '[{"role":"ceo","full_name":"New Boss"}]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', b1, 'category_id', v_cat)));
  reset role;
  raise notice '% vendor edit logged as edit only (status rows % -> %, edit rows %)',
    case when (select count(*) from public.supplier_change_log where supplier_id = v1 and event = 'status') = n
          and (select count(*) from public.supplier_change_log where supplier_id = v1 and event = 'edit') = 1
         then 'OK  ' else 'FAIL' end,
    n,
    (select count(*) from public.supplier_change_log where supplier_id = v1 and event = 'status'),
    (select count(*) from public.supplier_change_log where supplier_id = v1 and event = 'edit');

  -- writing the same status again logs nothing
  select count(*) into n from public.supplier_change_log where supplier_id = v1;
  update public.suppliers set status = status where id = v1;
  raise notice '% same status written again logs nothing',
    case when (select count(*) from public.supplier_change_log where supplier_id = v1) = n then 'OK  ' else 'FAIL' end;

  -- the vendor still cannot read the log
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.supplier_change_log;
  raise notice '% vendor cannot read the history (% rows)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;
  reset role;
end $$;

rollback;
