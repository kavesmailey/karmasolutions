-- Test for the open fields (description, email, website) in update_my_supplier.
-- Rolled back at the end: nothing is saved.
begin;

create function pg_temp.as_user(uid uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  set local role authenticated;
end $f$;

insert into auth.users (id, email) values ('f0000000-0000-0000-0000-000000000001', 'open-adm@example.com');
insert into public.user_roles (user_id, role) values ('f0000000-0000-0000-0000-000000000001', 'admin');
insert into auth.users (id, phone) values ('f0000000-0000-0000-0000-000000000002', '989120000077');

do $$
declare
  vnd uuid := 'f0000000-0000-0000-0000-000000000002';
  s uuid; b uuid; c uuid;
  code text; st text; d text; e text; w text; n int;
  offerings jsonb; locs jsonb;
begin
  insert into public.suppliers (name, national_id, created_by, registration_number)
    values ('OPEN-1', '99999999977', vnd, 'R1') returning id into s;
  insert into public.supplier_logins (supplier_id, login_phone) values (s, '09120000077');
  insert into public.brands (name_en) values ('open-test-brand') returning id into b;
  select id into c from public.categories where parent_id is not null limit 1;
  insert into public.supplier_offerings (supplier_id, brand_id, category_id) values (s, b, c);
  insert into public.supplier_locations (supplier_id, kind, address) values (s, 'head_office', 'A');
  update public.suppliers set status = 'published', description = 'old' where id = s;

  offerings := jsonb_build_array(jsonb_build_object('brand_id', b, 'category_id', c));
  locs := jsonb_build_array(jsonb_build_object('kind', 'head_office', 'address', 'A'));

  -- 1. description only
  perform pg_temp.as_user(vnd);
  perform public.update_my_supplier('{"description":"new desc"}'::jsonb, locs, '[]'::jsonb, offerings);
  reset role;
  select status, description into st, d from public.suppliers where id = s;
  select count(*) into n from public.notifications where supplier_id = s and type = 'updated';
  raise notice '% description only -> stays published, text saved (% / %)',
    case when st = 'published' and d = 'new desc' then 'OK  ' else 'FAIL' end, st, d;
  raise notice '% admin is told (updated notifications: %)', case when n >= 1 then 'OK  ' else 'FAIL' end, n;

  -- 2. email and website only
  perform pg_temp.as_user(vnd);
  perform public.update_my_supplier('{"description":"new desc","email":"a@b.co","website":"b.co"}'::jsonb, locs, '[]'::jsonb, offerings);
  reset role;
  select status, email, website into st, e, w from public.suppliers where id = s;
  raise notice '% email and website -> stays published (% / % / %)',
    case when st = 'published' and e = 'a@b.co' and w = 'b.co' then 'OK  ' else 'FAIL' end, st, e, w;

  -- 3. same values again
  perform pg_temp.as_user(vnd);
  begin perform public.update_my_supplier('{"description":"new desc","email":"a@b.co","website":"b.co"}'::jsonb, locs, '[]'::jsonb, offerings); code := 'none';
  exception when others then code := sqlstate; end;
  reset role;
  raise notice '% nothing changed -> no_changes (%)', case when code = 'P0011' then 'OK  ' else 'FAIL' end, code;

  -- 4. fields missing from the request are left alone
  perform pg_temp.as_user(vnd);
  begin perform public.update_my_supplier('{}'::jsonb, locs, '[]'::jsonb, offerings); code := 'none';
  exception when others then code := sqlstate; end;
  reset role;
  select description into d from public.suppliers where id = s;
  raise notice '% missing fields untouched (% / %)', case when code = 'P0011' and d = 'new desc' then 'OK  ' else 'FAIL' end, code, d;

  -- 5. clearing the description
  perform pg_temp.as_user(vnd);
  perform public.update_my_supplier('{"description":"","email":"a@b.co","website":"b.co"}'::jsonb, locs, '[]'::jsonb, offerings);
  reset role;
  select status, description into st, d from public.suppliers where id = s;
  raise notice '% clearing the description -> stays published, empty (% / %)',
    case when st = 'published' and d is null then 'OK  ' else 'FAIL' end, st, d;

  -- 6. a location changes -> back to review
  perform pg_temp.as_user(vnd);
  perform public.update_my_supplier('{"email":"a@b.co","website":"b.co"}'::jsonb,
    jsonb_build_array(jsonb_build_object('kind', 'head_office', 'address', 'B')), '[]'::jsonb, offerings);
  reset role;
  select status into st from public.suppliers where id = s;
  raise notice '% location change -> pending_review (%)', case when st = 'pending_review' then 'OK  ' else 'FAIL' end, st;

  -- 7. a locked field cannot be changed
  update public.suppliers set status = 'published' where id = s;
  perform pg_temp.as_user(vnd);
  begin perform public.update_my_supplier('{"registration_number":"R2","email":"a@b.co","website":"b.co"}'::jsonb,
    jsonb_build_array(jsonb_build_object('kind', 'head_office', 'address', 'B')), '[]'::jsonb, offerings); code := 'none';
  exception when others then code := sqlstate; end;
  reset role;
  select registration_number into d from public.suppliers where id = s;
  raise notice '% registration number stays locked (% / %)', case when code = 'P0011' and d = 'R1' then 'OK  ' else 'FAIL' end, code, d;

  -- 8. rejected company: any change goes back to review
  update public.suppliers set status = 'pending_review' where id = s;
  update public.suppliers set status = 'rejected', rejection_reason = 'x' where id = s;
  perform pg_temp.as_user(vnd);
  perform public.update_my_supplier('{"description":"after reject","email":"a@b.co","website":"b.co"}'::jsonb,
    jsonb_build_array(jsonb_build_object('kind', 'head_office', 'address', 'B')), '[]'::jsonb, offerings);
  reset role;
  select status into st from public.suppliers where id = s;
  raise notice '% rejected + description only -> pending_review (%)', case when st = 'pending_review' then 'OK  ' else 'FAIL' end, st;

  -- 9. needs revision: same
  update public.suppliers set status = 'needs_revision', status_reason = 'x' where id = s;
  perform pg_temp.as_user(vnd);
  perform public.update_my_supplier('{"description":"after revision","email":"a@b.co","website":"b.co"}'::jsonb,
    jsonb_build_array(jsonb_build_object('kind', 'head_office', 'address', 'B')), '[]'::jsonb, offerings);
  reset role;
  select status into st from public.suppliers where id = s;
  raise notice '% needs_revision + description only -> pending_review (%)', case when st = 'pending_review' then 'OK  ' else 'FAIL' end, st;

  -- 10. inactive company cannot edit
  update public.suppliers set status = 'published' where id = s;
  update public.suppliers set status = 'inactive', status_reason = 'x' where id = s;
  perform pg_temp.as_user(vnd);
  begin perform public.update_my_supplier('{"description":"z"}'::jsonb, locs, '[]'::jsonb, offerings); code := 'none';
  exception when others then code := sqlstate; end;
  reset role;
  raise notice '% inactive -> blocked (%)', case when code = 'P0010' then 'OK  ' else 'FAIL' end, code;
end $$;

rollback;
