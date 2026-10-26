-- Test for the automatic vendor role. Rolled back at the end: nothing is saved.
begin;

insert into auth.users (id, phone)
  values ('b0000000-0000-0000-0000-000000000001', '989120000001');
insert into auth.users (id, email)
  values ('b0000000-0000-0000-0000-000000000002', 'trigger-test@example.com');

do $$
declare n int; r text;
begin
  select role into r from public.user_roles
    where user_id = 'b0000000-0000-0000-0000-000000000001';
  raise notice '% phone signup -> role %',
    case when r = 'vendor' then 'OK  ' else 'FAIL' end, r;

  select count(*) into n from public.user_roles
    where user_id = 'b0000000-0000-0000-0000-000000000002';
  raise notice '% email signup -> no automatic role (rows: %)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;
end $$;

rollback;
