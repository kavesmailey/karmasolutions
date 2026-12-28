-- Test: changing the login phone moves access to the new owner.
-- Rolled back at the end. Run on the LOCAL database only.
begin;

do $$
declare
  u1 uuid := 'f2000000-0000-0000-0000-000000000001';
  u2 uuid := 'f2000000-0000-0000-0000-000000000002';
  s1 uuid;
  got uuid;
  n bigint;
begin
  insert into auth.users (id, phone) values (u1, '989120000081');
  insert into auth.users (id, phone) values (u2, '989120000082');
  insert into public.suppliers (name, national_id, created_by)
    values ('R-1', '66666666601', u1) returning id into s1;
  insert into public.supplier_logins (supplier_id, login_phone)
    values (s1, '09120000081');

  -- T1: saving the same phone keeps the link (same upsert as the admin edit)
  insert into public.supplier_logins (supplier_id, login_phone)
    values (s1, '09120000081')
    on conflict (supplier_id) do update set login_phone = excluded.login_phone;
  select auth_user_id into got from public.supplier_logins where supplier_id = s1;
  raise notice '% same phone keeps the link',
    case when got = u1 then 'OK  ' else 'FAIL' end;

  -- T2: a phone owned by another vendor moves the link
  insert into public.supplier_logins (supplier_id, login_phone)
    values (s1, '09120000082')
    on conflict (supplier_id) do update set login_phone = excluded.login_phone;
  select auth_user_id into got from public.supplier_logins where supplier_id = s1;
  raise notice '% new owner is linked',
    case when got = u2 then 'OK  ' else 'FAIL' end;

  -- T3: a phone nobody owns yet leaves the company unlinked
  update public.supplier_logins set login_phone = '09120000083' where supplier_id = s1;
  select auth_user_id into got from public.supplier_logins where supplier_id = s1;
  raise notice '% old account loses access',
    case when got is null then 'OK  ' else 'FAIL' end;

  -- T4: the vendor who created the company gets no more decisions
  update public.suppliers set status = 'published' where id = s1;
  select count(*) into n from public.notifications
   where supplier_id = s1 and recipient_id = u1;
  raise notice '% old creator gets no notice (rows %)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;
end $$;

rollback;
