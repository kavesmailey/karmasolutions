-- Enable pgcrypto for gen_random_uuid()
create extension if not exists pgcrypto;

-- ============================================================
-- categories
-- ============================================================
create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  parent_id uuid references categories(id) on delete restrict,
  created_at timestamptz not null default now()
);

-- Enforce max two levels: a category that already has a parent
-- cannot itself be used as a parent.
create or replace function categories_enforce_two_levels()
returns trigger
language plpgsql
as $$
begin
  if new.parent_id is not null then
    if exists (
      select 1
      from categories
      where id = new.parent_id
        and parent_id is not null
    ) then
      raise exception 'Only two category levels are allowed: category % is already a subcategory and cannot be a parent', new.parent_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger categories_enforce_two_levels_trigger
before insert or update on categories
for each row
execute function categories_enforce_two_levels();

-- ============================================================
-- suppliers
-- ============================================================
create table suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  status text not null default 'draft'
    check (status in ('draft', 'pending_review', 'published', 'rejected')),
  description text,
  phone text,
  email text,
  website text,
  address text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Keep updated_at fresh on every UPDATE.
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger suppliers_set_updated_at_trigger
before update on suppliers
for each row
execute function set_updated_at();

-- ============================================================
-- supplier_categories (many-to-many)
-- ============================================================
create table supplier_categories (
  supplier_id uuid not null references suppliers(id) on delete cascade,
  category_id uuid not null references categories(id) on delete restrict,
  primary key (supplier_id, category_id)
);

-- Enforce that category_id references a subcategory (parent_id not null).
create or replace function supplier_categories_enforce_subcategory()
returns trigger
language plpgsql
as $$
begin
  if not exists (
    select 1
    from categories
    where id = new.category_id
      and parent_id is not null
  ) then
    raise exception 'category_id % must reference a subcategory (a category with a non-null parent_id)', new.category_id;
  end if;
  return new;
end;
$$;

create trigger supplier_categories_enforce_subcategory_trigger
before insert or update on supplier_categories
for each row
execute function supplier_categories_enforce_subcategory();

-- ============================================================
-- user_roles
-- ============================================================
create table user_roles (
  user_id uuid primary key references auth.users(id),
  role text not null check (role in ('admin', 'editor', 'viewer'))
);

-- ============================================================
-- change_requests
-- ============================================================
create table change_requests (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references suppliers(id) on delete cascade,
  requested_by uuid references auth.users(id),
  proposed_changes jsonb not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
