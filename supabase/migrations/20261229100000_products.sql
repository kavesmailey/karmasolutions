-- Products, stage one: general introduction only (no technical specs yet).
-- Vendor or admin registers; admin or editor approves.
-- Code GG-SS-NNNNN is given at the first approval and never changes.

create sequence public.product_number_seq;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  brand_id uuid not null references public.brands(id),
  category_id uuid not null references public.categories(id),
  name text not null check (btrim(name) <> '' and char_length(name) <= 150),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  model text check (char_length(model) <= 100),
  description text check (char_length(description) <= 2000),
  image_path text check (image_path like supplier_id::text || '/%'),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  created_by uuid references auth.users(id) on delete set null,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index products_supplier_idx on public.products (supplier_id);
create index products_category_idx on public.products (category_id);

create function public.guard_product()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text := public.get_my_role()::text;
  v_system text[] := array['status', 'code', 'reviewed_by', 'reviewed_at', 'updated_at'];
  v_changed boolean;
  v_slug text;
begin
  -- brand and category must be ones this company registered
  if tg_op = 'INSERT'
     or (new.brand_id, new.category_id) is distinct from (old.brand_id, old.category_id) then
    if not exists (
      select 1 from public.supplier_offerings o
        join public.categories c on c.id = o.category_id
       where o.supplier_id = new.supplier_id and o.brand_id = new.brand_id
         and o.category_id = new.category_id and c.parent_id is not null
    ) then
      raise exception 'brand and category are not offered by this supplier'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' then
    new.status := 'pending';
    new.code := null;
    new.created_by := auth.uid();
    new.reviewed_by := null;
    new.reviewed_at := null;
    return new;
  end if;

  if new.supplier_id is distinct from old.supplier_id then
    raise exception 'a product cannot move to another supplier' using errcode = '42501';
  end if;

  new.code := old.code;
  new.created_by := old.created_by;
  new.reviewed_by := old.reviewed_by;
  new.reviewed_at := old.reviewed_at;
  v_changed := (to_jsonb(new) - v_system) is distinct from (to_jsonb(old) - v_system);

  if v_role = 'editor' and v_changed then
    raise exception 'editor may only approve or reject' using errcode = '42501';
  end if;

  if v_role = 'vendor' then
    if new.status is distinct from old.status then
      raise exception 'vendor cannot change the status' using errcode = '42501';
    end if;
    -- any change goes back to review
    if v_changed then
      new.status := 'pending';
    end if;
  elsif new.status is distinct from old.status then
    new.reviewed_by := auth.uid();
    new.reviewed_at := now();
    if new.status = 'approved' and new.code is null then
      select slug into v_slug from public.categories where id = new.category_id;
      new.code := coalesce(substring(v_slug from '^c([0-9]+-[0-9]+)$'), '00-00')
        || '-' || lpad(nextval('public.product_number_seq')::text, 5, '0');
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create trigger products_guard
  before insert or update on public.products
  for each row execute function public.guard_product();

alter table public.products enable row level security;
revoke all on public.products from anon;

create policy products_select on public.products for select to authenticated
  using (public.get_my_role() in ('admin', 'editor')
         or (public.get_my_role() = 'vendor' and supplier_id = public.get_my_supplier_id()));

create policy products_insert on public.products for insert to authenticated
  with check (public.get_my_role() = 'admin'
              or (public.get_my_role() = 'vendor' and supplier_id = public.get_my_supplier_id()));

create policy products_update on public.products for update to authenticated
  using (public.get_my_role() in ('admin', 'editor')
         or (public.get_my_role() = 'vendor' and supplier_id = public.get_my_supplier_id()))
  with check (public.get_my_role() in ('admin', 'editor')
              or (public.get_my_role() = 'vendor' and supplier_id = public.get_my_supplier_id()));

-- a vendor removes only products that were never approved
create policy products_delete on public.products for delete to authenticated
  using (public.get_my_role() = 'admin'
         or (public.get_my_role() = 'vendor' and supplier_id = public.get_my_supplier_id()
             and code is null));

-- one image per product, private, 2 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', false, 2097152, array['image/jpeg', 'image/png']);

create policy product_images_select on storage.objects for select to authenticated
  using (bucket_id = 'product-images'
         and (public.get_my_role() in ('admin', 'editor')
              or (public.get_my_role() = 'vendor'
                  and (storage.foldername(name))[1] = public.get_my_supplier_id()::text)));

create policy product_images_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'product-images'
              and (public.get_my_role() = 'admin'
                   or (public.get_my_role() = 'vendor'
                       and (storage.foldername(name))[1] = public.get_my_supplier_id()::text)));

-- an image still used by a product cannot be removed by the vendor
create policy product_images_delete on storage.objects for delete to authenticated
  using (bucket_id = 'product-images'
         and (public.get_my_role() = 'admin'
              or (public.get_my_role() = 'vendor'
                  and (storage.foldername(name))[1] = public.get_my_supplier_id()::text
                  and not exists (select 1 from public.products p where p.image_path = objects.name))));
