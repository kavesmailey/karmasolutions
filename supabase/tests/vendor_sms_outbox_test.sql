-- Test for the supplier SMS queue. Rolled back at the end: nothing is saved.
begin;

delete from public.suppliers;
delete from public.notifications;
delete from public.sms_outbox;

insert into auth.users (id, phone) values ('e0000000-0000-0000-0000-000000000001', '989120000001');
insert into auth.users (id, email) values ('e0000000-0000-0000-0000-000000000002', 'sms-admin2@example.com');
insert into public.user_roles (user_id, role) values ('e0000000-0000-0000-0000-000000000002', 'admin');

do $$
declare
  vnd uuid := 'e0000000-0000-0000-0000-000000000001';
  adm uuid := 'e0000000-0000-0000-0000-000000000002';
  s uuid; s2 uuid; n int; r record; code text; vid text;
begin
  -- vendor registers a company
  insert into public.suppliers (name, national_id, created_by) values ('SMS-V', '99999999901', vnd)
    returning id, vendor_id into s, vid;
  select * into r from public.sms_outbox order by id desc limit 1;
  raise notice '% vendor registration -> received (% % %)',
    case when r.kind = 'received' and r.phone = '09120000001' and r.token = vid then 'OK  ' else 'FAIL' end,
    r.kind, r.phone, r.token;

  -- admin enters a company: no message
  select count(*) into n from public.sms_outbox;
  insert into public.suppliers (name, national_id, created_by) values ('SMS-A', '99999999902', adm)
    returning id into s2;
  raise notice '% admin-entered company -> no message',
    case when (select count(*) from public.sms_outbox) = n then 'OK  ' else 'FAIL' end;

  -- decisions on the vendor's company
  update public.suppliers set status = 'published' where id = s;
  select kind into code from public.sms_outbox order by id desc limit 1;
  raise notice '% approved -> approved (%)', case when code = 'approved' then 'OK  ' else 'FAIL' end, code;

  update public.suppliers set status = 'needs_revision', status_reason = 'x' where id = s;
  select kind into code from public.sms_outbox order by id desc limit 1;
  raise notice '% needs_revision -> revision (%)', case when code = 'revision' then 'OK  ' else 'FAIL' end, code;

  update public.suppliers set status = 'inactive', status_reason = 'x' where id = s;
  select kind into code from public.sms_outbox order by id desc limit 1;
  raise notice '% inactive -> inactive (%)', case when code = 'inactive' then 'OK  ' else 'FAIL' end, code;

  update public.suppliers set status = 'pending_review' where id = s;
  update public.suppliers set status = 'rejected', rejection_reason = 'x' where id = s;
  select kind into code from public.sms_outbox order by id desc limit 1;
  raise notice '% rejected -> rejected (%)', case when code = 'rejected' then 'OK  ' else 'FAIL' end, code;

  -- the queue: next, done, retry limit, age limit
  select count(*) into n from public.sms_outbox_next();
  raise notice '% queue lists pending messages (%)', case when n = 5 then 'OK  ' else 'FAIL' end, n;

  perform public.sms_outbox_done((select min(id) from public.sms_outbox), true);
  select count(*) into n from public.sms_outbox_next();
  raise notice '% sent message leaves the queue (%)', case when n = 4 then 'OK  ' else 'FAIL' end, n;

  perform public.sms_outbox_done((select max(id) from public.sms_outbox), false, 'boom');
  perform public.sms_outbox_done((select max(id) from public.sms_outbox), false, 'boom');
  perform public.sms_outbox_done((select max(id) from public.sms_outbox), false, 'boom');
  select count(*) into n from public.sms_outbox_next();
  raise notice '% after 3 failures it stops retrying (%)', case when n = 3 then 'OK  ' else 'FAIL' end, n;

  update public.sms_outbox set created_at = now() - interval '2 days'
    where id = (select min(id) from public.sms_outbox where sent_at is null);
  select count(*) into n from public.sms_outbox_next();
  raise notice '% messages older than a day are skipped (%)', case when n = 2 then 'OK  ' else 'FAIL' end, n;

  -- a vendor without a phone number gets nothing
  insert into auth.users (id, email) values ('e0000000-0000-0000-0000-000000000003', 'nophone@example.com');
  insert into public.user_roles (user_id, role) values ('e0000000-0000-0000-0000-000000000003', 'vendor');
  select count(*) into n from public.sms_outbox;
  insert into public.suppliers (name, national_id, created_by)
    values ('SMS-N', '99999999903', 'e0000000-0000-0000-0000-000000000003');
  raise notice '% vendor without phone -> no message',
    case when (select count(*) from public.sms_outbox) = n then 'OK  ' else 'FAIL' end;

  -- logged-in users cannot touch the queue
  perform set_config('request.jwt.claims', json_build_object('sub', vnd, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vnd::text, true);
  set local role authenticated;
  begin perform * from public.sms_outbox_next(); code := 'none';
  exception when others then code := sqlstate; end;
  raise notice '% logged-in users cannot read the queue (%)', case when code = '42501' then 'OK  ' else 'FAIL' end, code;
  begin perform * from public.sms_outbox; code := 'none';
  exception when others then code := sqlstate; end;
  raise notice '% logged-in users cannot read the table (%)', case when code = '42501' then 'OK  ' else 'FAIL' end, code;
  reset role;
end $$;

rollback;
