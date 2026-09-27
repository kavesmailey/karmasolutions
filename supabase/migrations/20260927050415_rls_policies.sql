-- ============================================================
-- Helper: get_my_role()
-- Returns the role of the currently authenticated user.
-- security definer so it can read user_roles without triggering
-- RLS recursion; explicit search_path for safety.
-- ============================================================
create or replace function get_my_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select role from user_roles where user_id = auth.uid();
$$;

-- ============================================================
-- Enable Row Level Security
-- ============================================================
alter table categories enable row level security;
alter table suppliers enable row level security;
alter table supplier_categories enable row level security;
alter table user_roles enable row level security;
alter table change_requests enable row level security;

-- ============================================================
-- categories
-- ============================================================
create policy "categories_select_authenticated"
on categories
for select
to authenticated
using (true);

create policy "categories_insert_admin"
on categories
for insert
to authenticated
with check (get_my_role() = 'admin');

create policy "categories_update_admin"
on categories
for update
to authenticated
using (get_my_role() = 'admin')
with check (get_my_role() = 'admin');

create policy "categories_delete_admin"
on categories
for delete
to authenticated
using (get_my_role() = 'admin');

-- ============================================================
-- suppliers
-- ============================================================
create policy "suppliers_select_authenticated"
on suppliers
for select
to authenticated
using (true);

create policy "suppliers_insert_admin_editor"
on suppliers
for insert
to authenticated
with check (get_my_role() in ('admin', 'editor'));

create policy "suppliers_update_admin"
on suppliers
for update
to authenticated
using (get_my_role() = 'admin')
with check (get_my_role() = 'admin');

create policy "suppliers_delete_admin"
on suppliers
for delete
to authenticated
using (get_my_role() = 'admin');

-- ============================================================
-- supplier_categories
-- ============================================================
create policy "supplier_categories_select_authenticated"
on supplier_categories
for select
to authenticated
using (true);

create policy "supplier_categories_insert_admin_editor"
on supplier_categories
for insert
to authenticated
with check (get_my_role() in ('admin', 'editor'));

create policy "supplier_categories_update_admin"
on supplier_categories
for update
to authenticated
using (get_my_role() = 'admin')
with check (get_my_role() = 'admin');

create policy "supplier_categories_delete_admin"
on supplier_categories
for delete
to authenticated
using (get_my_role() = 'admin');

-- ============================================================
-- user_roles
-- ============================================================
create policy "user_roles_select_admin_or_self"
on user_roles
for select
to authenticated
using (get_my_role() = 'admin' or user_id = auth.uid());

create policy "user_roles_insert_admin"
on user_roles
for insert
to authenticated
with check (get_my_role() = 'admin');

create policy "user_roles_update_admin"
on user_roles
for update
to authenticated
using (get_my_role() = 'admin')
with check (get_my_role() = 'admin');

create policy "user_roles_delete_admin"
on user_roles
for delete
to authenticated
using (get_my_role() = 'admin');

-- ============================================================
-- change_requests
-- ============================================================
create policy "change_requests_select_admin_or_own"
on change_requests
for select
to authenticated
using (get_my_role() = 'admin' or requested_by = auth.uid());

create policy "change_requests_insert_admin_editor_own"
on change_requests
for insert
to authenticated
with check (
  get_my_role() in ('admin', 'editor')
  and requested_by = auth.uid()
);

create policy "change_requests_update_admin"
on change_requests
for update
to authenticated
using (get_my_role() = 'admin')
with check (get_my_role() = 'admin');

create policy "change_requests_delete_admin"
on change_requests
for delete
to authenticated
using (get_my_role() = 'admin');
