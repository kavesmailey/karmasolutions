-- Test: upload, review and visibility of supplier documents.
-- Rolled back at the end. Run on the LOCAL database only.
begin;

do $$
declare
  editor_id uuid := 'f4000000-0000-0000-0000-000000000002';
  vendor_id uuid := 'f4000000-0000-0000-0000-000000000003';
  own_company uuid;
  other_company uuid;
  n bigint;
begin
  insert into auth.users (id, email) values (editor_id, 'doc-editor@example.com');
  insert into public.user_roles (user_id, role) values (editor_id, 'editor');
  insert into auth.users (id, phone) values (vendor_id, '989120000091');
  insert into public.suppliers (name, national_id)
    values ('D-own', '44444444401') returning id into own_company;
  insert into public.suppliers (name, national_id)
    values ('D-other', '44444444402') returning id into other_company;
  insert into public.supplier_logins (supplier_id, login_phone)
    values (own_company, '09120000091');

  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor_id::text, true);
  set local role authenticated;

  insert into storage.objects (bucket_id, name)
    values ('supplier-documents', own_company || '/a.pdf');
  insert into public.supplier_documents (supplier_id, doc_type, file_path)
    values (own_company, 'license', own_company || '/a.pdf');
  raise notice 'OK   vendor uploads own document';

  begin
    insert into storage.objects (bucket_id, name)
      values ('supplier-documents', other_company || '/b.pdf');
    raise notice 'FAIL vendor wrote into another folder';
  exception when insufficient_privilege then
    raise notice 'OK   other folder is closed';
  end;

  begin
    insert into public.supplier_documents (supplier_id, doc_type, file_path, status)
      values (own_company, 'iso', own_company || '/c.pdf', 'approved');
    raise notice 'FAIL vendor approved own document';
  exception when insufficient_privilege then
    raise notice 'OK   vendor cannot upload as approved';
  end;

  update public.supplier_documents set status = 'approved';
  get diagnostics n = row_count;
  raise notice '% vendor cannot approve (rows %)', case when n = 0 then 'OK  ' else 'FAIL' end, n;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', editor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  set local role authenticated;

  update public.supplier_documents set status = 'approved' where supplier_id = own_company;
  select count(*) into n from public.supplier_documents
   where supplier_id = own_company and status = 'approved' and reviewed_by = editor_id;
  raise notice '% editor approves (rows %)', case when n = 1 then 'OK  ' else 'FAIL' end, n;

  begin
    update public.supplier_documents set doc_type = 'x' where supplier_id = own_company;
    raise notice 'FAIL editor changed the title';
  exception when insufficient_privilege then
    raise notice 'OK   only the status can change';
  end;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor_id::text, true);
  set local role authenticated;

  delete from public.supplier_documents;
  get diagnostics n = row_count;
  raise notice '% approved document stays (rows %)', case when n = 0 then 'OK  ' else 'FAIL' end, n;

  reset role;
end $$;

rollback;
