-- Test: document notices. Rolled back at the end. LOCAL database only.
begin;

do $$
declare
  editor_id uuid := 'f5000000-0000-0000-0000-000000000002';
  vendor_id uuid := 'f5000000-0000-0000-0000-000000000003';
  company uuid;
  n bigint;
begin
  insert into auth.users (id, email) values (editor_id, 'ntf-editor@example.com');
  insert into public.user_roles (user_id, role) values (editor_id, 'editor');
  insert into auth.users (id, phone) values (vendor_id, '989120000095');
  insert into public.suppliers (name, national_id)
    values ('N-doc', '33333333301') returning id into company;
  insert into public.supplier_logins (supplier_id, login_phone)
    values (company, '09120000095');

  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor_id::text, true);
  set local role authenticated;
  insert into public.supplier_documents (supplier_id, doc_type, file_path) values
    (company, 'one', company || '/1.pdf'), (company, 'two', company || '/2.pdf');
  reset role;

  select count(*) into n from public.notifications
   where supplier_id = company and recipient_id = editor_id and type = 'document_submitted';
  raise notice '% editor gets one notice for two uploads (rows %)',
    case when n = 1 then 'OK  ' else 'FAIL' end, n;

  perform set_config('request.jwt.claims',
    json_build_object('sub', editor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  set local role authenticated;
  update public.supplier_documents set status = 'approved'
   where supplier_id = company and doc_type = 'one';
  reset role;

  select count(*) into n from public.notifications
   where supplier_id = company and type = 'document_submitted' and read_at is null
     and recipient_id = editor_id;
  raise notice '% notice stays while one is pending (rows %)',
    case when n = 1 then 'OK  ' else 'FAIL' end, n;

  set local role authenticated;
  update public.supplier_documents set status = 'rejected'
   where supplier_id = company and doc_type = 'two';
  reset role;

  select count(*) into n from public.notifications
   where supplier_id = company and type = 'document_submitted' and read_at is null;
  raise notice '% notice closes when nothing is pending (rows %)',
    case when n = 0 then 'OK  ' else 'FAIL' end, n;

  select count(*) into n from public.notifications
   where recipient_id = vendor_id and type in ('document_approved', 'document_rejected');
  raise notice '% vendor learns both results (rows %)',
    case when n = 2 then 'OK  ' else 'FAIL' end, n;
end $$;

rollback;
