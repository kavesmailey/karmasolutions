-- Test for list_users and set_user_role. Rolled back at the end: nothing is saved.
begin;

insert into auth.users (id, email) values
  ('c0000000-0000-0000-0000-000000000001', 'adm@example.com'),
  ('c0000000-0000-0000-0000-000000000002', 'edt@example.com'),
  ('c0000000-0000-0000-0000-000000000003', 'new@example.com');
insert into auth.users (id, phone) values
  ('c0000000-0000-0000-0000-000000000004', '989120000004');
insert into public.user_roles (user_id, role) values
  ('c0000000-0000-0000-0000-000000000001', 'admin'),
  ('c0000000-0000-0000-0000-000000000002', 'editor');

create temp table res (name text, ok boolean, info text);
grant all on res to public;

create function pg_temp.as_user(uid uuid) returns void language plpgsql as $f$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  set local role authenticated;
end $f$;

do $$
declare
  adm uuid := 'c0000000-0000-0000-0000-000000000001';
  edt uuid := 'c0000000-0000-0000-0000-000000000002';
  nw  uuid := 'c0000000-0000-0000-0000-000000000003';
  vnd uuid := 'c0000000-0000-0000-0000-000000000004';
  r text; ph text; code text;
begin
  perform pg_temp.as_user(adm);

  select u.phone into ph from public.list_users() u where u.id = vnd;
  insert into res values ('phone shown as 09...', ph = '09120000004', ph);

  select u.role into r from public.list_users() u where u.id = vnd;
  insert into res values ('phone signup listed as vendor', r = 'vendor', r);

  perform public.set_user_role(nw, 'viewer');
  select role into r from public.user_roles where user_id = nw;
  insert into res values ('user without role gets viewer', r = 'viewer', r);

  perform public.set_user_role(nw, 'editor');
  select role into r from public.user_roles where user_id = nw;
  insert into res values ('viewer -> editor', r = 'editor', r);

  begin perform public.set_user_role(adm, 'viewer'); code := 'none';
  exception when others then code := sqlstate; end;
  insert into res values ('own role blocked', code = 'P0021', code);

  begin perform public.set_user_role(vnd, 'editor'); code := 'none';
  exception when others then code := sqlstate; end;
  insert into res values ('vendor role blocked', code = 'P0023', code);

  begin perform public.set_user_role(nw, 'vendor'); code := 'none';
  exception when others then code := sqlstate; end;
  insert into res values ('assigning vendor blocked', code = 'P0020', code);

  begin perform public.set_user_role('c0000000-0000-0000-0000-0000000000ff', 'viewer'); code := 'none';
  exception when others then code := sqlstate; end;
  insert into res values ('unknown user', code = 'P0022', code);

  perform pg_temp.as_user(edt);
  begin perform public.set_user_role(nw, 'viewer'); code := 'none';
  exception when others then code := sqlstate; end;
  insert into res values ('editor cannot change roles', code = '42501', code);
  begin perform * from public.list_users(); code := 'none';
  exception when others then code := sqlstate; end;
  insert into res values ('editor cannot list users', code = '42501', code);
end $$;

reset role;
do $$
declare x record;
begin
  for x in select * from res loop
    raise notice '% %  (%)', case when x.ok then 'OK  ' else 'FAIL' end, x.name, x.info;
  end loop;
end $$;

rollback;
