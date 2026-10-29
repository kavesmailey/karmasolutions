-- Test for vendor brand creation inside register_supplier.
-- Rolled back at the end: nothing is saved. (On the server the VND sequence
-- is not rolled back; reset it afterwards only if suppliers is empty.)
begin;

insert into auth.users (id, phone) values
  ('d0000000-0000-0000-0000-000000000001', '989120000011'),
  ('d0000000-0000-0000-0000-000000000002', '989120000012'),
  ('d0000000-0000-0000-0000-000000000003', '989120000013');

do $$
declare
  v_cat uuid := (select id from public.categories order by id limit 1);
  v_key text := public.brand_key(E'سیمان تست');
  v_id1 uuid;
  v_id2 uuid;
  n bigint;
  b1 uuid;
  b2 uuid;
begin
  if v_cat is null then
    raise exception 'test needs at least one row in categories';
  end if;

  -- vendor 1 registers with a NEW brand
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'd0000000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-000000000001', true);
  set local role authenticated;

  v_id1 := public.register_supplier(
    '{"name":"T-b1","national_id":"88888888881"}'::jsonb,
    '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'brand_name_fa', E'سیمان تست',
      'brand_name_en', 'Test Cement',
      'category_id', v_cat)),
    'b1@example.com');

  select count(*) into n from public.brands where public.brand_key(name_fa) = v_key;
  raise notice '% new brand created by vendor 1 (rows %)',
    case when n = 1 then 'OK  ' else 'FAIL' end, n;

  -- vendor 2 writes the same brand differently (Arabic yeh, extra spaces,
  -- other letter case in the English name): must reuse the same brand
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'd0000000-0000-0000-0000-000000000002', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-000000000002', true);

  v_id2 := public.register_supplier(
    '{"name":"T-b2","national_id":"88888888882"}'::jsonb,
    '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb,
    jsonb_build_array(jsonb_build_object(
      'brand_name_fa', E'سيمان   تست ',
      'brand_name_en', 'test cement',
      'category_id', v_cat)),
    'b2@example.com');

  select count(*) into n from public.brands where public.brand_key(name_fa) = v_key;
  raise notice '% same brand written differently does not create a duplicate (rows %)',
    case when n = 1 then 'OK  ' else 'FAIL' end, n;

  -- a vendor cannot write to brands directly
  begin
    insert into public.brands (name_en) values ('T-direct-insert');
    raise notice 'FAIL vendor inserted into brands directly';
  exception when insufficient_privilege then
    raise notice 'OK   vendor cannot insert into brands directly';
  end;

  -- a vendor cannot call the helper directly
  begin
    perform public.resolve_or_create_brand('x', 'y');
    raise notice 'FAIL vendor called resolve_or_create_brand';
  exception when insufficient_privilege then
    raise notice 'OK   vendor cannot call resolve_or_create_brand';
  end;

  -- vendor 3: limits
  perform set_config('request.jwt.claims',
    json_build_object('sub', 'd0000000-0000-0000-0000-000000000003', 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', 'd0000000-0000-0000-0000-000000000003', true);

  begin
    perform public.register_supplier(
      '{"name":"T-b3","national_id":"88888888883"}'::jsonb,
      '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb,
      (select jsonb_agg(jsonb_build_object('brand_name_en', 'B' || g, 'category_id', v_cat))
         from generate_series(1, 11) g),
      'b3@example.com');
    raise notice 'FAIL 11 new brands were accepted';
  exception when sqlstate 'P0008' then
    raise notice 'OK   more than 10 new brands rejected';
  end;

  begin
    perform public.register_supplier(
      '{"name":"T-b3","national_id":"88888888883"}'::jsonb,
      '[{"kind":"head_office","address":"x"}]'::jsonb, '[]'::jsonb,
      jsonb_build_array(jsonb_build_object(
        'brand_name_fa', repeat('a', 101), 'category_id', v_cat)),
      'b3@example.com');
    raise notice 'FAIL overlong brand name was accepted';
  exception when sqlstate 'P0006' then
    raise notice 'OK   overlong brand name rejected';
  end;

  reset role;

  -- both suppliers point to the very same brand row
  select brand_id into b1 from public.supplier_offerings where supplier_id = v_id1;
  select brand_id into b2 from public.supplier_offerings where supplier_id = v_id2;
  raise notice '% both suppliers share one brand id',
    case when b1 is not null and b1 = b2 then 'OK  ' else 'FAIL' end;
end $$;

rollback;
