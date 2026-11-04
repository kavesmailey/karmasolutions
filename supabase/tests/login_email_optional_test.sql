-- Test: vendor registration without an email. Rolled back at the end.
-- Run on the LOCAL database only (the vendor id sequence is not rolled back).
begin;

insert into auth.users (id, phone) values
  ('f2000000-0000-0000-0000-000000000001', '989120000081'),
  ('f2000000-0000-0000-0000-000000000002', '989120000082'),
  ('f2000000-0000-0000-0000-000000000003', '989120000083');

do $$
declare
  id1 uuid; id2 uuid;
  n bigint;
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'f2000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'f2000000-0000-0000-0000-000000000001', true);
  set local role authenticated;

  id1 := public.register_supplier(
    '{"name":"E-1","national_id":"66666666601"}'::jsonb,
    '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb, '[]'::jsonb);

  perform set_config('request.jwt.claims',
    json_build_object('sub', 'f2000000-0000-0000-0000-000000000002', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'f2000000-0000-0000-0000-000000000002', true);

  id2 := public.register_supplier(
    '{"name":"E-2","national_id":"66666666602"}'::jsonb,
    '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, '   ');

  reset role;

  select count(*) into n from public.supplier_logins
   where supplier_id in (id1, id2) and login_email is null;
  raise notice '% two vendors registered without an email (rows %)',
    case when n = 2 then 'OK  ' else 'FAIL' end, n;

  -- an email that is given is still validated
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'f2000000-0000-0000-0000-000000000003', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'f2000000-0000-0000-0000-000000000003', true);
  set local role authenticated;
  begin
    perform public.register_supplier(
      '{"name":"E-3","national_id":"66666666603"}'::jsonb,
      '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'not-an-email');
    raise notice 'FAIL an invalid email was accepted';
  exception when check_violation then
    raise notice 'OK   an invalid email is still rejected';
  end;
  reset role;
end $$;

rollback;
