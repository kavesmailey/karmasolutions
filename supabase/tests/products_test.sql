-- Test: products. Rolled back at the end. Run on the LOCAL database only.
begin;

do $$
declare
  editor_id uuid := 'f6000000-0000-0000-0000-000000000002';
  vendor_id uuid := 'f6000000-0000-0000-0000-000000000003';
  company uuid;
  brand uuid;
  cat uuid;
  other_cat uuid;
  product uuid;
  first_code text;
  r record;
  n bigint;
begin
  insert into auth.users (id, email) values (editor_id, 'prd-editor@example.com');
  insert into public.user_roles (user_id, role) values (editor_id, 'editor');
  insert into auth.users (id, phone) values (vendor_id, '989120000096');
  insert into public.suppliers (name, national_id)
    values ('P-own', '22222222201') returning id into company;
  insert into public.supplier_logins (supplier_id, login_phone)
    values (company, '09120000096');
  insert into public.brands (name_fa) values ('product-test-brand') returning id into brand;
  select id into cat from public.categories where slug = 'c01-01';
  select id into other_cat from public.categories where slug = 'c01-02';
  insert into public.supplier_offerings (supplier_id, brand_id, category_id)
    values (company, brand, cat);

  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor_id::text, true);
  set local role authenticated;

  insert into public.products
    (supplier_id, brand_id, category_id, name, country_code, status, code)
    values (company, brand, cat, 'cement', 'IR', 'approved', 'X')
    returning id into product;
  select status, code into r from public.products where id = product;
  raise notice '% new product is pending without code',
    case when r.status = 'pending' and r.code is null then 'OK  ' else 'FAIL' end;

  begin
    insert into public.products (supplier_id, brand_id, category_id, name, country_code)
      values (company, brand, other_cat, 'lime', 'IR');
    raise notice 'FAIL unregistered category accepted';
  exception when check_violation then
    raise notice 'OK   unregistered category refused';
  end;

  begin
    update public.products set status = 'approved' where id = product;
    raise notice 'FAIL vendor approved own product';
  exception when insufficient_privilege then
    raise notice 'OK   vendor cannot approve';
  end;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', editor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  set local role authenticated;

  update public.products set status = 'approved' where id = product;
  select code into first_code from public.products where id = product;
  raise notice '% approval gives a code (%)',
    case when first_code ~ '^01-01-[0-9]{5}$' then 'OK  ' else 'FAIL' end, first_code;

  begin
    update public.products set name = 'x' where id = product;
    raise notice 'FAIL editor changed the name';
  exception when insufficient_privilege then
    raise notice 'OK   editor only reviews';
  end;

  reset role;
  perform set_config('request.jwt.claims',
    json_build_object('sub', vendor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', vendor_id::text, true);
  set local role authenticated;

  update public.products set name = 'cement 2' where id = product;
  select status, code into r from public.products where id = product;
  raise notice '% edit returns to review and keeps the code',
    case when r.status = 'pending' and r.code = first_code then 'OK  ' else 'FAIL' end;

  delete from public.products where id = product;
  get diagnostics n = row_count;
  raise notice '% coded product stays (rows %)', case when n = 0 then 'OK  ' else 'FAIL' end, n;

  reset role;
end $$;

rollback;
