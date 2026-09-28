-- Add English name to categories (developer-maintained, used for search).
alter table public.categories
  add column if not exists name_en text;

-- Brands table.
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name_fa text,
  name_en text,
  created_at timestamptz not null default now(),
  constraint brands_name_not_empty check (
    btrim(coalesce(name_fa, '')) <> ''
    or btrim(coalesce(name_en, '')) <> ''
  )
);

create unique index if not exists brands_name_fa_key
  on public.brands (name_fa)
  where name_fa is not null;

create unique index if not exists brands_name_en_lower_key
  on public.brands (lower(name_en))
  where name_en is not null;

-- Supplier <-> brand join table.
create table if not exists public.supplier_brands (
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete restrict,
  primary key (supplier_id, brand_id)
);

-- Row Level Security.
alter table public.brands enable row level security;
alter table public.supplier_brands enable row level security;

-- brands policies.
drop policy if exists "brands_select_authenticated" on public.brands;
create policy "brands_select_authenticated"
  on public.brands
  for select
  to authenticated
  using (true);

drop policy if exists "brands_insert_admin_editor" on public.brands;
create policy "brands_insert_admin_editor"
  on public.brands
  for insert
  to authenticated
  with check (public.get_my_role() in ('admin', 'editor'));

drop policy if exists "brands_update_admin" on public.brands;
create policy "brands_update_admin"
  on public.brands
  for update
  to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');

drop policy if exists "brands_delete_admin" on public.brands;
create policy "brands_delete_admin"
  on public.brands
  for delete
  to authenticated
  using (public.get_my_role() = 'admin');

-- supplier_brands policies.
drop policy if exists "supplier_brands_select_authenticated" on public.supplier_brands;
create policy "supplier_brands_select_authenticated"
  on public.supplier_brands
  for select
  to authenticated
  using (true);

drop policy if exists "supplier_brands_insert_admin_editor" on public.supplier_brands;
create policy "supplier_brands_insert_admin_editor"
  on public.supplier_brands
  for insert
  to authenticated
  with check (public.get_my_role() in ('admin', 'editor'));

drop policy if exists "supplier_brands_update_admin" on public.supplier_brands;
create policy "supplier_brands_update_admin"
  on public.supplier_brands
  for update
  to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');

drop policy if exists "supplier_brands_delete_admin" on public.supplier_brands;
create policy "supplier_brands_delete_admin"
  on public.supplier_brands
  for delete
  to authenticated
  using (public.get_my_role() = 'admin');
