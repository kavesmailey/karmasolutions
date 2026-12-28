-- Test: who can read and write supplier documents.
-- Rolled back at the end. Run on the LOCAL database only.
begin;

do $$
declare
  admin_id uuid := 'f4000000-0000-0000-0000-000000000001';
  editor_id uuid := 'f4000000-0000-0000-0000-000000000002';
  vendor_id uuid := 'f4000000-0000-0000-0000-000000000003';
  own_company uuid;
  other_company uuid;
  n bigint;
begin
  insert into auth.users (id, email) values
    (admin_id, 'doc-admin@example.com'), (editor_id, 'doc-editor@example.com');
  insert into public.user_roles (user_id, role) values
    (admin_id, 'admin'), (editor_id, 'editor');
  insert into auth.users (id, phone) values (vendor_id, '989120000091');
  insert into public.suppliers (name, national_id)
    values ('D-own', '44444444401') returning id into own_company;
  insert into public.suppliers (name, national_id)
    values ('D-other', '44444444402') returning id into other_company;
  insert into public.supplier_logins (supplier_id, login_phone)
    values (own_company, '09120000091');

  -- T1: admin writes
  perform set_config('request.jwt.claims',
    json_build_object('sub', admin_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  set local role authenticated;
  insert into public.supplier_documents (supplier_id, doc_type, expires_on) values
    (own_company, 'license', '2027-01-01'), (other_company, 'license', null);
  raise notice 'OK   admin adds documents';

  -- T2: editor reads but cannot write
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', editor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  set local role authenticated;
  select count(*) into n from public.supplier_documents
   where supplier_id in (own_company, other_company);
  raise notice '% editor reads (rows %)', case when n = 2 then 'OK  ' else 'FAIL' end, n;
  begin
    insert into public.supplier_documents (supplier_id, doc_type) values (own_company, 'x');
    raise notice 'FAIL editor added a document';
  exception when insufficient_privilege then
    raise notice 'OK   editor cannot write';
  end;

  -- T3: vendor sees only their own and cannot change it
  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor_id::text, true);
  set local role authenticated;
  select count(*) into n from public.supplier_documents;
  raise notice '% vendor sees only own (rows %)', case when n = 1 then 'OK  ' else 'FAIL' end, n;
  update public.supplier_documents set expires_on = '2030-01-01';
  get diagnostics n = row_count;
  raise notice '% vendor cannot change (rows %)', case when n = 0 then 'OK  ' else 'FAIL' end, n;

  reset role;
end $$;

rollback;
