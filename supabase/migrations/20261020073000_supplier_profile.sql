-- Supplier profile: activity types, registration info, people, locations.
-- Head-office and factory contacts move to supplier_locations, so the old
-- address and phone columns on suppliers are dropped.

alter table public.suppliers
  add column activity_types text[] not null default '{}',
  add column registration_number text,
  add column registration_year smallint,
  add column national_id text;

alter table public.suppliers
  add constraint suppliers_activity_types_check
    check (activity_types <@ array['production', 'supply']::text[]),
  add constraint suppliers_registration_year_check
    check (registration_year between 1300 and 1500),
  add constraint suppliers_national_id_format
    check (national_id ~ '^[0-9]{11}$'),
  add constraint suppliers_national_id_key unique (national_id);

alter table public.suppliers drop column address, drop column phone;

create table public.supplier_locations (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  kind text not null check (kind in ('head_office', 'factory')),
  address text,
  phone text,
  created_at timestamptz not null default now(),
  constraint supplier_locations_not_empty
    check (nullif(btrim(address), '') is not null or nullif(btrim(phone), '') is not null)
);

create index supplier_locations_supplier_id_idx on public.supplier_locations (supplier_id);
create unique index supplier_locations_one_head_office
  on public.supplier_locations (supplier_id) where kind = 'head_office';

create table public.supplier_contacts (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  role text not null
    check (role in ('ceo', 'board_member', 'sales_manager', 'technical_manager')),
  full_name text not null check (btrim(full_name) <> ''),
  phone text,
  created_at timestamptz not null default now()
);

create index supplier_contacts_supplier_id_idx on public.supplier_contacts (supplier_id);
create unique index supplier_contacts_one_ceo
  on public.supplier_contacts (supplier_id) where role = 'ceo';

alter table public.supplier_locations enable row level security;
alter table public.supplier_contacts enable row level security;

-- Locations: readable by every signed-in user, like the old address column.
create policy supplier_locations_select_authenticated
  on public.supplier_locations for select to authenticated using (true);

-- People: personal phone numbers, internal staff only.
create policy supplier_contacts_select_admin_editor
  on public.supplier_contacts for select to authenticated
  using (public.get_my_role() in ('admin', 'editor'));

-- Insert: admin always; editor only for a supplier they created that is still pending.
create policy supplier_locations_insert
  on public.supplier_locations for insert to authenticated
  with check (
    public.get_my_role() = 'admin'
    or (
      public.get_my_role() = 'editor'
      and exists (
        select 1 from public.suppliers s
        where s.id = supplier_id and s.created_by = auth.uid() and s.status = 'pending_review'
      )
    )
  );

create policy supplier_contacts_insert
  on public.supplier_contacts for insert to authenticated
  with check (
    public.get_my_role() = 'admin'
    or (
      public.get_my_role() = 'editor'
      and exists (
        select 1 from public.suppliers s
        where s.id = supplier_id and s.created_by = auth.uid() and s.status = 'pending_review'
      )
    )
  );

create policy supplier_locations_update_admin
  on public.supplier_locations for update to authenticated
  using (public.get_my_role() = 'admin') with check (public.get_my_role() = 'admin');
create policy supplier_locations_delete_admin
  on public.supplier_locations for delete to authenticated
  using (public.get_my_role() = 'admin');

create policy supplier_contacts_update_admin
  on public.supplier_contacts for update to authenticated
  using (public.get_my_role() = 'admin') with check (public.get_my_role() = 'admin');
create policy supplier_contacts_delete_admin
  on public.supplier_contacts for delete to authenticated
  using (public.get_my_role() = 'admin');
