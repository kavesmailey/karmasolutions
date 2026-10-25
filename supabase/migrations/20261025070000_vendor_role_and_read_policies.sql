-- Vendor role foundation + tighter read policies.
-- Closes two gaps: (1) users without a role could read everything,
-- (2) a future vendor would have been able to read every supplier.
-- Viewer behaviour is NOT changed here (still reads all rows); the
-- restricted "published only" directory view comes in the next migration.

-- 1) allow the vendor role
alter table public.user_roles drop constraint user_roles_role_check;
alter table public.user_roles
  add constraint user_roles_role_check
  check (role = any (array['admin','editor','viewer','vendor']));

-- 2) which supplier belongs to the current user (via supplier_logins.auth_user_id).
-- SECURITY DEFINER because supplier_logins is admin-only under RLS.
create or replace function public.get_my_supplier_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select supplier_id from public.supplier_logins where auth_user_id = auth.uid();
$$;

revoke all on function public.get_my_supplier_id() from public;
grant execute on function public.get_my_supplier_id() to authenticated;

-- 3) read policies: no role = no access; vendor = own company only
drop policy suppliers_select_authenticated on public.suppliers;
create policy suppliers_select on public.suppliers
  for select to authenticated
  using (
    get_my_role() = any (array['admin','editor','viewer'])
    or (get_my_role() = 'vendor' and id = get_my_supplier_id())
  );

drop policy supplier_offerings_select_authenticated on public.supplier_offerings;
create policy supplier_offerings_select on public.supplier_offerings
  for select to authenticated
  using (
    get_my_role() = any (array['admin','editor','viewer'])
    or (get_my_role() = 'vendor' and supplier_id = get_my_supplier_id())
  );

drop policy supplier_locations_select_authenticated on public.supplier_locations;
create policy supplier_locations_select on public.supplier_locations
  for select to authenticated
  using (
    get_my_role() = any (array['admin','editor','viewer'])
    or (get_my_role() = 'vendor' and supplier_id = get_my_supplier_id())
  );

-- contacts: admin/editor policy already exists; add the vendor's own rows
create policy supplier_contacts_select_vendor_own on public.supplier_contacts
  for select to authenticated
  using (get_my_role() = 'vendor' and supplier_id = get_my_supplier_id());
