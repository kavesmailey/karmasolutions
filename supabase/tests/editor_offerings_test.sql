-- Test: an editor adds offerings only to their own pending company.
-- Rolled back at the end. Run on the LOCAL database only.
begin;

do $$
declare
  editor_id uuid := 'f3000000-0000-0000-0000-000000000001';
  other_company uuid;
  own_company uuid;
  brand uuid;
  categories uuid[];
begin
  insert into auth.users (id, email) values (editor_id, 'editor-test@example.com');
  insert into public.user_roles (user_id, role) values (editor_id, 'editor');
  insert into public.brands (name_fa) values ('editor-test-brand') returning id into brand;
  categories := array(select id from public.categories where parent_id is not null limit 2);
  insert into public.suppliers (name, national_id)
    values ('E-other', '55555555501') returning id into other_company;
  update public.suppliers set status = 'published' where id = other_company;

  perform set_config('request.jwt.claims',
    json_build_object('sub', editor_id::text, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', editor_id::text, true);
  set local role authenticated;

  -- T1: the normal "new supplier" form still works
  own_company := public.create_supplier_with_details(
    '{"name":"E-own","national_id":"55555555502"}'::jsonb,
    '[]'::jsonb, '[]'::jsonb,
    jsonb_build_array(jsonb_build_object('brand_id', brand, 'category_id', categories[1])));
  raise notice 'OK   editor registers a company with offerings';

  -- T2: another company is closed to the editor
  begin
    insert into public.supplier_offerings (supplier_id, brand_id, category_id)
      values (other_company, brand, categories[1]);
    raise notice 'FAIL editor added an offering to a published company';
  exception when insufficient_privilege then
    raise notice 'OK   published company is protected';
  end;

  -- T3: after approval the editor's own company is closed too
  reset role;
  update public.suppliers set status = 'published' where id = own_company;
  set local role authenticated;
  begin
    insert into public.supplier_offerings (supplier_id, brand_id, category_id)
      values (own_company, brand, categories[2]);
    raise notice 'FAIL editor changed an approved company';
  exception when insufficient_privilege then
    raise notice 'OK   own company is protected after approval';
  end;

  reset role;
end $$;

rollback;
