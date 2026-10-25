-- RLS read test for the vendor role migration.
-- Everything runs inside one transaction and is rolled back at the end,
-- so nothing is saved. Safe on local and on the server.
begin;

-- fake users (ids only)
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

-- two published companies, A and B
insert into public.suppliers (name, national_id, status, created_by) values
  ('T-company-A', '11111111111', 'published', 'a0000000-0000-0000-0000-000000000002'),
  ('T-company-B', '22222222222', 'published', 'a0000000-0000-0000-0000-000000000002');

insert into public.supplier_locations (supplier_id, kind, address)
  select id, 'head_office', 'T-addr-' || right(name, 1)
  from public.suppliers where national_id in ('11111111111', '22222222222');

insert into public.supplier_contacts (supplier_id, role, full_name)
  select id, 'ceo', 'T-ceo-' || right(name, 1)
  from public.suppliers where national_id in ('11111111111', '22222222222');

-- vendor user 5 owns company A
insert into public.supplier_logins (supplier_id, login_phone, login_email, auth_user_id)
  select id, '09120000001', 'a-test@example.com', 'a0000000-0000-0000-0000-000000000005'
  from public.suppliers where national_id = '11111111111';

create function pg_temp.chk(lbl text, uid uuid, es int, ec int, el int, eg int)
returns void language plpgsql as $$
declare s bigint; c bigint; l bigint; g bigint;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', uid::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  set local role authenticated;
  select count(*) into s from public.suppliers where national_id in ('11111111111', '22222222222');
  select count(*) into c from public.supplier_contacts where full_name in ('T-ceo-A', 'T-ceo-B');
  select count(*) into l from public.supplier_locations where address in ('T-addr-A', 'T-addr-B');
  select count(*) into g from public.supplier_logins where login_phone in ('09120000001', '09120000002');
  reset role;
  raise notice '% % | suppliers % (want %) contacts % (want %) locations % (want %) logins % (want %)',
    case when s = es and c = ec and l = el and g = eg then 'OK  ' else 'FAIL' end,
    lbl, s, es, c, ec, l, el, g, eg;
end $$;

select pg_temp.chk('admin      ', 'a0000000-0000-0000-0000-000000000001', 2, 2, 2, 1);
select pg_temp.chk('editor     ', 'a0000000-0000-0000-0000-000000000002', 2, 2, 2, 0);
select pg_temp.chk('viewer     ', 'a0000000-0000-0000-0000-000000000003', 2, 0, 2, 0);
select pg_temp.chk('no role    ', 'a0000000-0000-0000-0000-000000000004', 0, 0, 0, 0);
select pg_temp.chk('vendor A   ', 'a0000000-0000-0000-0000-000000000005', 1, 1, 1, 0);
select pg_temp.chk('vendor free', 'a0000000-0000-0000-0000-000000000006', 0, 0, 0, 0);

rollback;
