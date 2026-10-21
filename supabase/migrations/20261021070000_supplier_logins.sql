-- Login identity of a supplier (mobile and/or email). Admin-only for now.
-- auth_user_id stays empty until the supplier signs in for the first time.

create table public.supplier_logins (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null unique references public.suppliers(id) on delete cascade,
  login_phone text,
  login_email text,
  auth_user_id uuid unique references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint supplier_logins_has_identifier
    check (login_phone is not null or login_email is not null),
  constraint supplier_logins_phone_format
    check (login_phone ~ '^09[0-9]{9}$'),
  constraint supplier_logins_email_format
    check (login_email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  constraint supplier_logins_phone_key unique (login_phone)
);

create unique index supplier_logins_email_key
  on public.supplier_logins (lower(login_email));

alter table public.supplier_logins enable row level security;

create policy supplier_logins_admin_all
  on public.supplier_logins for all to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');
