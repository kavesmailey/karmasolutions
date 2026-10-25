-- Viewers no longer read the base tables. They read two limited views that
-- show only PUBLISHED suppliers and only: id, vendor id, company name, and
-- the brand/category list. National id, registration data, addresses, phones
-- and people are never exposed through these views.
--
-- The views run with the owner's rights (default, not security_invoker), so
-- they bypass table RLS; the role check is inside the view itself.
-- Deploy this together with the app change that makes viewer pages read
-- from these views, otherwise viewers will see empty lists.

create or replace view public.supplier_directory as
select s.id, s.vendor_id, s.name
from public.suppliers s
where s.status = 'published'
  and public.get_my_role() = any (array['admin', 'editor', 'viewer']);

create or replace view public.supplier_directory_offerings as
select
  o.supplier_id,
  b.id      as brand_id,
  b.name_fa as brand_name_fa,
  b.name_en as brand_name_en,
  c.id      as category_id,
  c.name    as category_name,
  c.name_en as category_name_en,
  p.name    as parent_category_name,
  p.name_en as parent_category_name_en
from public.supplier_offerings o
join public.suppliers s   on s.id = o.supplier_id
join public.brands b      on b.id = o.brand_id
join public.categories c  on c.id = o.category_id
left join public.categories p on p.id = c.parent_id
where s.status = 'published'
  and public.get_my_role() = any (array['admin', 'editor', 'viewer']);

revoke all on public.supplier_directory from public, anon;
revoke all on public.supplier_directory_offerings from public, anon;
grant select on public.supplier_directory to authenticated;
grant select on public.supplier_directory_offerings to authenticated;

-- remove viewer from the base-table read policies
drop policy suppliers_select on public.suppliers;
create policy suppliers_select on public.suppliers
  for select to authenticated
  using (
    get_my_role() = any (array['admin', 'editor'])
    or (get_my_role() = 'vendor' and id = get_my_supplier_id())
  );

drop policy supplier_offerings_select on public.supplier_offerings;
create policy supplier_offerings_select on public.supplier_offerings
  for select to authenticated
  using (
    get_my_role() = any (array['admin', 'editor'])
    or (get_my_role() = 'vendor' and supplier_id = get_my_supplier_id())
  );

drop policy supplier_locations_select on public.supplier_locations;
create policy supplier_locations_select on public.supplier_locations
  for select to authenticated
  using (
    get_my_role() = any (array['admin', 'editor'])
    or (get_my_role() = 'vendor' and supplier_id = get_my_supplier_id())
  );
