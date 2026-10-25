-- RLS read test (vendor role + viewer directory views).
-- Runs in one transaction and is rolled back at the end: nothing is saved.
-- NOTE: the VND sequence is NOT rolled back. On the server, reset it
-- afterwards only if the suppliers table is empty.
begin;

insert into auth.users (id) values
  ('a0000000-0000-0000-0000-000000000001'),  -- admin
  ('a0000000-0000-0000-0000-000000000002'),  -- editor
  ('a0000000-0000-0000-0000-000000000003'),  -- viewer
  ('a0000000-0000-0000-0000-000000000004'),  -- no role
  ('a0000000-0000-0000-0000-000000000005'),  -- vendor of company A
  ('a0000000-0000-0000-0000-000000000006');  -- vendor not linked to a company

insert into public.user_roles (user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'admin'),
  ('a0000000-0000-0000-0000-000000000002', 'editor'),
  ('a0000000-0000-0000-0000-000000000003', 'viewer'),
  ('a0000000-0000-0000-0000-000000000005', 'vendor'),
  ('a0000000-0000-0000-0000-000000000006', 'vendor');

-- A trigger forces every new supplier to pending_review, so A and B are
-- published by the update below. C stays pending_review (not published).
insert into public.suppliers (name, national_id, status, created_by) values
  ('T-company-A', '11111111111', 'pending_review', 'a0000000-0000-0000-0000-000000000002'),
  ('T-company-B', '22222222222', 'pending_review', 'a0000000-0000-0000-0000-000000000002'),
  ('T-company-C', '33333333333', 'pending_review', 'a0000000-0000-0000-0000-000000000002');

update public.suppliers set status = 'published'
  where national_id in ('11111111111', '22222222222');

insert into public.supplier_locations (supplier_id, kind, address)
  select id, 'head_office', 'T-addr-' || right(name, 1)
  from public.suppliers where national_id in ('11111111111', '22222222222');

insert into public.supplier_contacts (supplier_id, role, full_name)
  select id, 'ceo', 'T-ceo-' || right(name, 1)
  from public.suppliers where national_id in ('11111111111', '22222222222');

insert into public.supplier_logins (supplier_id, login_phone, login_email, auth_user_id)
  select id, '09120000001', 'a-test@example.com', 'a0000000-0000-0000-0000-000000000005'
  from public.suppliers where national_id = '11111111111';

-- one offering for A (published) and one for C (draft)
insert into public.brands (name_fa) values ('T-brand');
insert into public.supplier_offerings (supplier_id, brand_id, category_id)
  select s.id,
         (select id from public.brands where name_fa = 'T-brand'),
         (select id from public.categories where parent_id is not null limit 1)
  from public.suppliers s
  where s.national_id in ('11111111111', '33333333333');

create function pg_temp.chk(lbl text, uid uuid,
  es int, ec int, el int, eg int, eo int, eds int, edo int)
returns void language plpgsql as $$
declare s bigint; c bigint; l bigint; g bigint; o bigint; ds bigint; dof bigint;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  set local role authenticated;
  select count(*) into s from public.suppliers
    where national_id in ('11111111111', '22222222222', '33333333333');
  select count(*) into c from public.supplier_contacts where full_name in ('T-ceo-A', 'T-ceo-B');
  select count(*) into l from public.supplier_locations where address in ('T-addr-A', 'T-addr-B');
  select count(*) into g from public.supplier_logins where login_phone in ('09120000001', '09120000002');
  select count(*) into o from public.supplier_offerings
    where brand_id = (select id from public.brands where name_fa = 'T-brand');
  select count(*) into ds from public.supplier_directory
    where name in ('T-company-A', 'T-company-B', 'T-company-C');
  select count(*) into dof from public.supplier_directory_offerings where brand_name_fa = 'T-brand';
  reset role;
  raise notice '% % | tables: sup % (%) con % (%) loc % (%) login % (%) off % (%) | views: dir % (%) dir-off % (%)',
    case when s = es and c = ec and l = el and g = eg and o = eo and ds = eds and dof = edo
         then 'OK  ' else 'FAIL' end,
    lbl, s, es, c, ec, l, el, g, eg, o, eo, ds, eds, dof, edo;
end $$;

--                                    sup con loc login off | dir dir-off
select pg_temp.chk('admin      ', 'a0000000-0000-0000-0000-000000000001', 3, 2, 2, 1, 2, 2, 1);
select pg_temp.chk('editor     ', 'a0000000-0000-0000-0000-000000000002', 3, 2, 2, 0, 2, 2, 1);
select pg_temp.chk('viewer     ', 'a0000000-0000-0000-0000-000000000003', 0, 0, 0, 0, 0, 2, 1);
select pg_temp.chk('no role    ', 'a0000000-0000-0000-0000-000000000004', 0, 0, 0, 0, 0, 0, 0);
select pg_temp.chk('vendor A   ', 'a0000000-0000-0000-0000-000000000005', 1, 1, 1, 0, 1, 0, 0);
select pg_temp.chk('vendor free', 'a0000000-0000-0000-0000-000000000006', 0, 0, 0, 0, 0, 0, 0);

-- anonymous (not logged in) must not read the views at all
do $$
begin
  set local role anon;
  begin
    perform 1 from public.supplier_directory limit 1;
    raise notice 'FAIL anon can read supplier_directory';
  exception when insufficient_privilege then
    raise notice 'OK   anon blocked from supplier_directory';
  end;
  reset role;
end $$;

rollback;
