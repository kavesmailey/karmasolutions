-- Test: admin-entered suppliers get linked to the vendor who owns the phone.
-- Rolled back at the end. Run on the LOCAL database only.
begin;

do $$
declare
  u1 uuid := 'f1000000-0000-0000-0000-000000000001';
  u2 uuid := 'f1000000-0000-0000-0000-000000000002';
  u3 uuid := 'f1000000-0000-0000-0000-000000000003';
  u5 uuid := 'f1000000-0000-0000-0000-000000000005';
  s1 uuid; s2 uuid; s3 uuid; s5 uuid;
  got uuid;
  n bigint;
  r text;
begin
  -- T1: company entered first, vendor signs up later
  insert into public.suppliers (name, national_id) values ('L-1', '77777777701') returning id into s1;
  insert into public.supplier_logins (supplier_id, login_phone, login_email)
    values (s1, '09120000071', 'l1@example.com');
  select auth_user_id into got from public.supplier_logins where supplier_id = s1;
  raise notice '% not linked while nobody owns the phone',
    case when got is null then 'OK  ' else 'FAIL' end;

  insert into auth.users (id, phone) values (u1, '989120000071');
  select auth_user_id into got from public.supplier_logins where supplier_id = s1;
  raise notice '% vendor signing up later is linked to the company',
    case when got = u1 then 'OK  ' else 'FAIL' end;

  -- T2: vendor account exists first, admin enters the company later
  insert into auth.users (id, phone) values (u2, '989120000072');
  insert into public.suppliers (name, national_id) values ('L-2', '77777777702') returning id into s2;
  insert into public.supplier_logins (supplier_id, login_phone, login_email)
    values (s2, '09120000072', 'l2@example.com');
  select auth_user_id into got from public.supplier_logins where supplier_id = s2;
  raise notice '% company entered after the vendor signed up is linked at once',
    case when got = u2 then 'OK  ' else 'FAIL' end;

  -- T3: an account that is not a vendor is never linked
  insert into auth.users (id, phone) values (u3, '989120000073');
  update public.user_roles set role = 'admin' where user_id = u3;
  insert into public.suppliers (name, national_id) values ('L-3', '77777777703') returning id into s3;
  insert into public.supplier_logins (supplier_id, login_phone, login_email)
    values (s3, '09120000073', 'l3@example.com');
  select auth_user_id into got from public.supplier_logins where supplier_id = s3;
  raise notice '% non-vendor account is not linked',
    case when got is null then 'OK  ' else 'FAIL' end;

  -- T4: changing the login phone links when the new phone belongs to a vendor
  insert into public.suppliers (name, national_id) values ('L-5', '77777777705') returning id into s5;
  insert into public.supplier_logins (supplier_id, login_phone, login_email)
    values (s5, '09120000075', 'l5@example.com');
  insert into auth.users (id, phone) values (u5, '989120000076');
  update public.supplier_logins set login_phone = '09120000076' where supplier_id = s5;
  select auth_user_id into got from public.supplier_logins where supplier_id = s5;
  raise notice '% phone change links to the vendor owning the new phone',
    case when got = u5 then 'OK  ' else 'FAIL' end;

  -- T5: the linked vendor sees the company and cannot register a second one
  perform set_config('request.jwt.claims',
    json_build_object('sub', u1::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u1::text, true);
  set local role authenticated;

  raise notice '% get_my_supplier_id returns the admin-entered company',
    case when public.get_my_supplier_id() = s1 then 'OK  ' else 'FAIL' end;
  select count(*) into n from public.suppliers;
  raise notice '% vendor sees exactly its own company (rows %)',
    case when n = 1 then 'OK  ' else 'FAIL' end, n;

  begin
    perform public.register_supplier(
      '{"name":"L-dup","national_id":"77777777799"}'::jsonb,
      '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'dup@example.com');
    raise notice 'FAIL second registration was accepted';
  exception when sqlstate 'P0003' then
    raise notice 'OK   already-linked vendor cannot register a second company';
  end;

  reset role;
end $$;

rollback;
