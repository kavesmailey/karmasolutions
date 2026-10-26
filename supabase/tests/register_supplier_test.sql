-- Test for register_supplier. Rolled back at the end: nothing is saved.
-- (On the server the VND sequence is not rolled back; reset it afterwards
-- only if the suppliers table is empty.)
begin;

-- two phone accounts (they get the vendor role from the trigger) and an editor
insert into auth.users (id, phone) values
  ('c0000000-0000-0000-0000-000000000001', '989120000001'),
  ('c0000000-0000-0000-0000-000000000003', '989120000003');
insert into auth.users (id) values ('c0000000-0000-0000-0000-000000000002');
insert into public.user_roles (user_id, role)
  values ('c0000000-0000-0000-0000-000000000002', 'editor');

do $$
declare
  v_id uuid; n bigint; st text; lp text; au uuid;
begin
  -- 1) vendor 1 registers a company
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'c0000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000001', true);
  set local role authenticated;

  v_id := public.register_supplier(
    '{"name":"T-reg-A","national_id":"55555555555","activity_types":["production"]}'::jsonb,
    '[{"kind":"head_office","address":"T-addr"}]'::jsonb,
    '[{"role":"ceo","full_name":"T-ceo"}]'::jsonb,
    '[]'::jsonb,
    'reg-test@example.com');

  select count(*), max(status) into n, st
    from public.suppliers where national_id = '55555555555';
  raise notice '% vendor sees own new company (rows %, status %)',
    case when n = 1 and st = 'pending_review' then 'OK  ' else 'FAIL' end, n, st;

  select count(*) into n from public.supplier_logins;
  raise notice '% vendor cannot read supplier_logins (rows %)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;

  -- 2) the same vendor cannot register a second company
  begin
    perform public.register_supplier(
      '{"name":"T-reg-A2","national_id":"66666666666"}'::jsonb,
      '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb, '[]'::jsonb,
      'reg2-test@example.com');
    raise notice 'FAIL second registration was allowed';
  exception when sqlstate 'P0003' then
    raise notice 'OK   second registration blocked';
  end;

  -- 3) vendor 3 cannot reuse the same national id
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'c0000000-0000-0000-0000-000000000003', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000003', true);
  begin
    perform public.register_supplier(
      '{"name":"T-reg-B","national_id":"55555555555"}'::jsonb,
      '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb, '[]'::jsonb,
      'reg3-test@example.com');
    raise notice 'FAIL duplicate national id was allowed';
  exception when unique_violation then
    raise notice 'OK   duplicate national id blocked';
  end;

  -- 4) an editor cannot use it
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'c0000000-0000-0000-0000-000000000002', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'c0000000-0000-0000-0000-000000000002', true);
  begin
    perform public.register_supplier(
      '{"name":"T-reg-E","national_id":"77777777777"}'::jsonb,
      '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb, '[]'::jsonb,
      'reg4-test@example.com');
    raise notice 'FAIL editor was allowed to register';
  exception when insufficient_privilege then
    raise notice 'OK   editor blocked';
  end;

  -- 5) anonymous cannot call it at all
  set local role anon;
  begin
    perform public.register_supplier('{"name":"T-reg-X"}'::jsonb);
    raise notice 'FAIL anon was allowed';
  exception when insufficient_privilege then
    raise notice 'OK   anon blocked';
  end;
  reset role;

  -- 6) the login row was created from the caller's own phone
  select login_phone, auth_user_id into lp, au
    from public.supplier_logins where supplier_id = v_id;
  raise notice '% login phone % / linked to vendor 1: %',
    case when lp = '09120000001' and au = 'c0000000-0000-0000-0000-000000000001'
         then 'OK  ' else 'FAIL' end, lp, au;
end $$;

rollback;
