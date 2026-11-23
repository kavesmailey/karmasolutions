-- Test for the admin SMS alert state. Rolled back at the end: nothing is saved.
begin;

-- start from an empty state (rolled back at the end)
delete from public.suppliers;
delete from public.notifications;
update public.admin_sms_state set last_sent_at = 'epoch';

insert into auth.users (id, email) values ('d0000000-0000-0000-0000-000000000001', 'sms-adm@example.com');
insert into public.user_roles (user_id, role) values ('d0000000-0000-0000-0000-000000000001', 'admin');

do $$
declare n int; s uuid; code text;
begin
  select public.admin_sms_due() into n;
  raise notice '% nothing pending -> 0 (got %)', case when n = 0 then 'OK  ' else 'FAIL' end, n;

  insert into public.suppliers (name, national_id) values ('SMS-1', '88888888801') returning id into s;
  select public.admin_sms_due() into n;
  raise notice '% new pending supplier -> due with count 1 (got %)', case when n = 1 then 'OK  ' else 'FAIL' end, n;

  perform public.admin_sms_mark_sent();
  select public.admin_sms_due() into n;
  raise notice '% right after sending -> 0 (got %)', case when n = 0 then 'OK  ' else 'FAIL' end, n;

  update public.admin_sms_state set last_sent_at = now() - interval '3 hours';
  update public.notifications set created_at = now() - interval '5 hours';
  select public.admin_sms_due() into n;
  raise notice '% 3 hours later but notification is older than last send -> 0 (got %)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;

  update public.notifications set created_at = now() + interval '1 minute';
  select public.admin_sms_due() into n;
  raise notice '% 3 hours later with something new -> due (got %)', case when n = 1 then 'OK  ' else 'FAIL' end, n;

  update public.admin_sms_state set last_sent_at = now() - interval '30 minutes';
  select public.admin_sms_due() into n;
  raise notice '% something new but last SMS only 30 min ago -> 0 (got %)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;

  update public.admin_sms_state set last_sent_at = 'epoch';
  update public.suppliers set status = 'published' where id = s;
  select public.admin_sms_due() into n;
  raise notice '% nobody pending anymore -> 0 (got %)', case when n = 0 then 'OK  ' else 'FAIL' end, n;

  set local role authenticated;
  begin perform public.admin_sms_due(); code := 'none';
  exception when others then code := sqlstate; end;
  raise notice '% logged-in users cannot call it (%)', case when code = '42501' then 'OK  ' else 'FAIL' end, code;
  reset role;
end $$;

rollback;
