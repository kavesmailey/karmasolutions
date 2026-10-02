-- Replace the separate supplier_categories / supplier_brands junction tables
-- with a single supplier_offerings table that ties a supplier to a
-- (brand, subcategory) pair.
drop table if exists public.supplier_categories cascade;
drop table if exists public.supplier_brands cascade;

create table public.supplier_offerings (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers (id) on delete cascade,
  brand_id uuid not null references public.brands (id) on delete restrict,
  category_id uuid not null references public.categories (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (supplier_id, brand_id, category_id)
);

-- Enforce that category_id references a subcategory (parent_id not null).
create or replace function public.supplier_offerings_enforce_subcategory()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.categories
    where id = new.category_id
      and parent_id is not null
  ) then
    raise exception 'category_id % must reference a subcategory (a category with a non-null parent_id)', new.category_id;
  end if;
  return new;
end;
$$;

create trigger supplier_offerings_enforce_subcategory_trigger
before insert or update on public.supplier_offerings
for each row
execute function public.supplier_offerings_enforce_subcategory();

-- Row Level Security.
alter table public.supplier_offerings enable row level security;

drop policy if exists "supplier_offerings_select_authenticated" on public.supplier_offerings;
create policy "supplier_offerings_select_authenticated"
  on public.supplier_offerings
  for select
  to authenticated
  using (true);

drop policy if exists "supplier_offerings_insert_admin_editor" on public.supplier_offerings;
create policy "supplier_offerings_insert_admin_editor"
  on public.supplier_offerings
  for insert
  to authenticated
  with check (public.get_my_role() in ('admin', 'editor'));

drop policy if exists "supplier_offerings_update_admin" on public.supplier_offerings;
create policy "supplier_offerings_update_admin"
  on public.supplier_offerings
  for update
  to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');

drop policy if exists "supplier_offerings_delete_admin" on public.supplier_offerings;
create policy "supplier_offerings_delete_admin"
  on public.supplier_offerings
  for delete
  to authenticated
  using (public.get_my_role() = 'admin');
